import { Router } from 'express'
import mongoose from 'mongoose'
import type { Server, Socket } from 'socket.io'
import { AccessToken } from 'livekit-server-sdk'
import { Call, Conversation, User, publicUser } from './models.ts'
import { requireAuth } from './auth.ts'

const RING_TIMEOUT_MS = Number(process.env.RING_TIMEOUT_MS) || 30_000
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS) || 10_000

// A short-lived LiveKit join token for one room. LiveKit refreshes it itself once connected.
export async function liveKit(room: string, user: any) {
  const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, { identity: String(user._id), name: user.name, ttl: '10m' })
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true })
  return { url: process.env.LIVEKIT_URL, room, token: await at.toJwt() }
}

// Calls that are ringing or in progress. MongoDB keeps the log; this map is the live state.
// ponytail: in-process state, so the server must run as one instance. Move to Redis to scale out.
type Active = { id: string, caller: string, callee: string, accepted: boolean, timer?: NodeJS.Timeout }
const active = new Map<string, Active>()
const inCall = (userId: string) => [...active.values()].find(c => c.caller === userId || c.callee === userId)

/*
  Signalling state machine (media itself goes through LiveKit):
    invite ──► ringing ──accept──► accepted ──end──► ended
                  │ reject  ──► rejected
                  │ timeout / caller hangs up / offline ──► missed
  Every finish emits one `call:ended {callId, status}` to both users' sockets.
*/
export function registerCallHandlers(io: Server, socket: Socket) {
  const me = socket.data.user
  const myId = String(me._id)
  const toUser = (id: string) => io.to(`user:${id}`)

  async function finish(call: Active, status: 'rejected' | 'missed' | 'ended') {
    if (active.get(call.id) !== call) return // already finished
    active.delete(call.id)
    clearTimeout(call.timer)
    await Call.updateOne({ _id: call.id }, { status, endedAt: new Date() })
    for (const id of [call.caller, call.callee]) toUser(id).emit('call:ended', { callId: call.id, status })
  }

  // Every handler answers through the socket.io ack callback: { error } or a result.
  const on = (event: string, fn: (data: any) => Promise<object | void>) =>
    socket.on(event, async (data, ack) => {
      let result
      try { result = await fn(data ?? {}) } catch (err) { console.error(event, err); result = { error: 'Something went wrong' } }
      if (typeof ack === 'function') ack(result ?? { ok: true })
    })

  on('call:invite', async ({ conversationId, kind }) => {
    if (kind !== 'audio' && kind !== 'video') return { error: 'Unknown call type' }
    if (!mongoose.isValidObjectId(conversationId)) return { error: 'Conversation not found' }
    const convo = await Conversation.findOne({ _id: conversationId, type: 'direct', members: me._id })
    if (!convo) return { error: 'Conversation not found' }
    const calleeId = String(convo.members.find(m => !m.equals(me._id)))
    const [caller, callee] = await Promise.all([User.findById(myId), User.findById(calleeId)])
    // One vague message for "blocked", "blocked you" and "calls off", so nobody learns who blocked whom.
    if (!caller || !callee || !callee.acceptCalls || callee.blocked.some(b => b.equals(myId)) || caller.blocked.some(b => b.equals(calleeId)))
      return { error: 'This user is not available for calls' }
    const online = (await io.in(`user:${calleeId}`).fetchSockets()).length > 0

    // No awaits between the busy check and active.set, so two invites can't both pass the check.
    if (inCall(myId)) return { error: 'You are already in a call' }
    if (inCall(calleeId)) return { error: 'User is busy on another call' }
    const _id = new mongoose.Types.ObjectId()
    const call: Active = { id: String(_id), caller: myId, callee: calleeId, accepted: false }
    if (online) active.set(call.id, call)

    await Call.create({ _id, conversation: convo._id, caller: myId, callee: calleeId, kind, status: online ? 'ringing' : 'missed', endedAt: online ? undefined : new Date() })
    if (!online) return { error: 'User is offline. They will see a missed call.' }

    call.timer = setTimeout(() => finish(call, 'missed'), RING_TIMEOUT_MS).unref()
    toUser(calleeId).emit('call:incoming', { callId: call.id, kind, conversationId, from: publicUser(caller) })
    // The caller joins the media room right away, so audio flows the moment the callee accepts.
    return { callId: call.id, ...(await liveKit(`call-${call.id}`, caller)) }
  })

  on('call:accept', async ({ callId }) => {
    const call = active.get(callId)
    if (!call || call.callee !== myId || call.accepted) return { error: 'This call is no longer ringing' }
    call.accepted = true
    clearTimeout(call.timer)
    await Call.updateOne({ _id: callId }, { status: 'accepted', answeredAt: new Date() })
    // Tell the caller, and the callee's other devices (so they stop ringing).
    for (const id of [call.caller, call.callee]) toUser(id).emit('call:accepted', { callId, by: socket.id })
    return liveKit(`call-${callId}`, me)
  })

  on('call:reject', async ({ callId }) => {
    const call = active.get(callId)
    if (!call || call.callee !== myId || call.accepted) return { error: 'This call is no longer ringing' }
    await finish(call, 'rejected')
  })

  on('call:end', async ({ callId }) => {
    const call = active.get(callId)
    if (!call || (call.caller !== myId && call.callee !== myId)) return { error: 'Call not found' }
    await finish(call, call.accepted ? 'ended' : call.caller === myId ? 'missed' : 'rejected')
  })

  // A dropped socket usually reconnects within seconds, so only end calls if this user stays gone.
  socket.on('disconnect', () => {
    setTimeout(async () => {
      if ((await io.in(`user:${myId}`).fetchSockets()).length) return
      const call = inCall(myId)
      if (call) await finish(call, call.accepted ? 'ended' : 'missed')
    }, RECONNECT_GRACE_MS).unref()
  })
}

export const callsRouter = Router()

callsRouter.get('/calls', requireAuth, async (req, res) => {
  const me = (req as any).user
  const calls = await Call.find({ $or: [{ caller: me._id }, { callee: me._id }] })
    .sort({ createdAt: -1 }).limit(100)
    .populate([{ path: 'caller', select: 'name role' }, { path: 'callee', select: 'name role' }])
  res.json(calls)
})
