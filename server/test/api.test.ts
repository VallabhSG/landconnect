import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import request from 'supertest'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { io as connect, type Socket } from 'socket.io-client'

Object.assign(process.env, {
  JWT_SECRET: 'test-secret',
  LIVEKIT_URL: 'wss://test.livekit.cloud',
  LIVEKIT_API_KEY: 'test-key',
  LIVEKIT_API_SECRET: 'test-secret-that-is-long-enough-for-hs256',
  RING_TIMEOUT_MS: '300',
})
const { createApp } = await import('../src/app.ts') // after env: calls.ts reads RING_TIMEOUT_MS on load

let mongo: MongoMemoryServer, server: any, url: string
before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  ;({ server } = createApp())
  await new Promise<void>(ok => server.listen(0, ok))
  url = `http://localhost:${server.address().port}`
})
after(async () => { server.close(); await mongoose.disconnect(); await mongo.stop() })

type U = { token: string, id: string }
const api = () => request(url)
const auth = (u: U) => ({ Authorization: `Bearer ${u.token}` })

async function register(name: string, role: string): Promise<U> {
  const res = await api().post('/auth/register').send({ name, email: `${name}@test.dev`, password: 'password123', role, phone: '9876543210' })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return { token: res.body.token, id: res.body.user.id }
}

// A seller with a listing, and a buyer who has contacted them about it.
async function pair(tag: string) {
  const seller = await register(`seller-${tag}`, 'seller')
  const buyer = await register(`buyer-${tag}`, 'buyer')
  const listing = (await api().post('/listings').set(auth(seller)).send({ title: `Plot ${tag}`, price: 2500000, lat: 12.97, lng: 77.59 })).body
  const convo = (await api().post(`/listings/${listing.id}/contact`).set(auth(buyer))).body
  return { seller, buyer, listing, convo }
}

const onlyPublicFields = (u: object) => assert.deepEqual(Object.keys(u).sort(), ['id', 'name', 'role'])

test('roles, ownership, membership and privacy', async () => {
  const { seller, buyer, listing, convo } = await pair('a')
  const broker = await register('broker-a', 'broker')

  assert.equal((await api().get('/listings')).status, 401)
  assert.equal((await api().post('/listings').set(auth(buyer)).send({ title: 'Nope', price: 1, lat: 0, lng: 0 })).status, 403)
  onlyPublicFields(listing.owner)
  assert.equal((await api().patch(`/listings/${listing.id}`).set(auth(broker)).send({ price: 1 })).status, 403)
  assert.equal((await api().patch(`/listings/${listing.id}`).set(auth(seller)).send({ price: 2400000 })).body.price, 2400000)

  convo.members.forEach(onlyPublicFields)
  assert.equal((await api().post(`/conversations/${convo.id}/messages`).set(auth(buyer)).send({ text: 'Is it available?' })).status, 201)
  assert.equal((await api().get(`/conversations/${convo.id}/messages`).set(auth(broker))).status, 404)

  assert.equal((await api().post('/rooms').set(auth(buyer)).send({ title: 'Site visit', memberIds: [broker.id] })).status, 403)
  const room = await api().post('/rooms').set(auth(buyer)).send({ title: 'Site visit', memberIds: [seller.id] })
  assert.equal(room.status, 201)
  assert.ok((await api().post(`/conversations/${room.body.id}/meeting`).set(auth(seller))).body.token)
  assert.equal((await api().post(`/conversations/${room.body.id}/meeting`).set(auth(broker))).status, 404)

  assert.equal((await api().post(`/users/${buyer.id}/block`).set(auth(seller))).status, 204)
  assert.equal((await api().post(`/conversations/${convo.id}/messages`).set(auth(buyer)).send({ text: 'Hello?' })).status, 403)
})

const socketFor = (u: U) => new Promise<Socket>((ok, fail) => {
  const s = connect(url, { auth: { token: u.token }, transports: ['websocket'] })
  s.once('connect', () => ok(s)).once('connect_error', fail)
})
const next = (s: Socket, event: string) => new Promise<any>(ok => s.once(event, ok))

test('call signalling: accept/end, busy, reject, missed, non-member, blocked', async () => {
  const { seller, buyer, convo } = await pair('b')
  const [b, s] = await Promise.all([socketFor(buyer), socketFor(seller)])
  const invite = () => b.emitWithAck('call:invite', { conversationId: convo.id, kind: 'video' })
  try {
    const incoming = next(s, 'call:incoming')
    const call1 = await invite()
    assert.ok(call1.callId && call1.token, JSON.stringify(call1))
    onlyPublicFields((await incoming).from)
    const accepted = next(b, 'call:accepted')
    assert.ok((await s.emitWithAck('call:accept', { callId: call1.callId })).token)
    await accepted
    assert.match((await invite()).error, /already in a call/)
    const ended = next(s, 'call:ended')
    await b.emitWithAck('call:end', { callId: call1.callId })
    assert.equal((await ended).status, 'ended')

    const call2 = await invite()
    const rejected = next(b, 'call:ended')
    await s.emitWithAck('call:reject', { callId: call2.callId })
    assert.equal((await rejected).status, 'rejected')

    const missed = next(b, 'call:ended')
    await invite()
    assert.equal((await missed).status, 'missed') // RING_TIMEOUT_MS = 300

    const outsider = await socketFor(await register('outsider-b', 'buyer'))
    assert.match((await outsider.emitWithAck('call:invite', { conversationId: convo.id, kind: 'audio' })).error, /not found/)
    outsider.close()

    await api().post(`/users/${buyer.id}/block`).set(auth(seller))
    assert.match((await invite()).error, /not available/)

    const log = (await api().get('/calls').set(auth(buyer))).body
    assert.deepEqual(log.map((c: any) => c.status), ['missed', 'rejected', 'ended'])
  } finally { b.close(); s.close() }
})
