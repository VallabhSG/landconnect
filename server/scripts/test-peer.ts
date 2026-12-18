// A scripted second user for testing calls with one phone or emulator. It logs in as a seller (and creates a
// listing the first time), answers incoming calls after 3 s, and joins LiveKit with the `lk` CLI to publish
// test video. Usage, from server/:
//   node --env-file=.env scripts/test-peer.ts listen            auto-answer every call (`reject` declines instead)
//   node --env-file=.env scripts/test-peer.ts call video|audio  call whoever last chatted with this user
// Env: API (default http://localhost:4000), DEMO_VIDEO (VP8 .ivf; default: lk's built-in H.264 demo, which
// Android emulators can't decode), plus LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET for `lk`.
import { spawn, type ChildProcess } from 'node:child_process'
import { io } from 'socket.io-client'

const API = process.env.API ?? 'http://localhost:4000'
const [mode = 'listen', kind = 'video'] = process.argv.slice(2)
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a)

async function api(path: string, body?: object, token?: string) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  return { status: res.status, data: res.status === 204 ? undefined : await res.json() }
}

const creds = { email: 'ravi.peer@test.local', password: 'peerpassword1' }
let auth = await api('/auth/login', creds)
if (auth.status !== 200) auth = await api('/auth/register', { ...creds, name: 'Ravi Kumar', role: 'seller' })
const { token, user } = auth.data
if (!(await api('/listings/mine', undefined, token)).data.length) await api('/listings', {
  title: '2 acre farmland near Hosur', description: 'Fertile red soil, borewell, road access. Clear title.',
  price: 4500000, areaSqft: 87120, address: 'Hosur, Tamil Nadu', lat: 12.7409, lng: 77.8253,
}, token)
log(`ready as ${user.name} (${creds.email})`)

let lk: ChildProcess | undefined
function joinMedia(room: string) {
  const media = process.env.DEMO_VIDEO ? ['--publish', process.env.DEMO_VIDEO, '--fps', '15'] : ['--publish-demo']
  lk = spawn('lk', ['--legacy-auth', 'room', 'join', '--auto-subscribe', '--identity', user.id, ...media, room], { stdio: 'ignore' })
  log('joined media room', room)
}
const leaveMedia = () => { lk?.kill('SIGINT'); lk = undefined }

const socket = io(API, { auth: { token }, transports: ['websocket'] })
socket.on('call:incoming', async (c: any) => {
  log(`incoming ${c.kind} call from ${c.from.name}`)
  await new Promise(r => setTimeout(r, 3000))
  if (mode === 'reject') return log('reject', await socket.emitWithAck('call:reject', { callId: c.callId }))
  const res = await socket.emitWithAck('call:accept', { callId: c.callId })
  if (res.error) return log('accept failed:', res.error)
  joinMedia(res.room)
})
socket.on('call:ended', (c: any) => { log('call ended:', c.status); leaveMedia(); if (mode === 'call') process.exit(0) })
socket.on('message:new', (m: any) => log('message:', m.text))

if (mode === 'call') socket.on('connect', async () => {
  const direct = (await api('/conversations', undefined, token)).data.filter((c: any) => c.type === 'direct')
  if (!direct.length) { log('No conversation yet: open this user\'s listing in the app and tap Chat first.'); process.exit(1) }
  const res = await socket.emitWithAck('call:invite', { conversationId: direct[0].id, kind })
  if (res.error) { log('invite failed:', res.error); process.exit(1) }
  joinMedia(res.room) // like the app: the caller waits in the media room while it rings
})
