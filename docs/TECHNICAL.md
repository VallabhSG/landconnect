# LandConnect: technical documentation

## 1. What it is

LandConnect is a prototype mobile marketplace for land. Sellers and brokers list plots with photos and a map pin. Buyers browse the plots and talk to the owner from inside the app by chat, audio call, video call, or a group meeting room. Nobody's phone number or email is ever shown to another user.

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Mobile | React Native 0.88, Expo SDK 58, TypeScript, Expo Router | One codebase for Android and iOS. File-based routes with `Stack.Protected` guards make auth gating declarative. |
| Calls (media) | LiveKit (open-source WebRTC SFU), `@livekit/react-native` | Handles NAT traversal (TURN), codecs, bandwidth adaptation and reconnection. These are the hard parts of WebRTC, and they are not where a prototype should spend its time. |
| Calls (signalling) | Socket.IO, our own state machine | Ringing, accept/reject, busy, missed and the call log are product logic, so they live in our server, next to the privacy rules. |
| Backend | Node.js 22 (native TypeScript), Express 5, Socket.IO 4 | One process serves both REST and realtime. There is no build step, because Node strips the types itself. |
| Database | MongoDB (Mongoose), GridFS for images | Flexible documents for listings, a built-in `2dsphere` geo index, and image storage without a separate bucket service. |
| Maps | Leaflet 1.9 + OpenStreetMap tiles in a WebView | No API key or billing account needed. A single HTML page serves as both the viewer and the pin picker. |
| Auth | bcrypt password hashes, JWT (7 days) in the device keychain (expo-secure-store) | Stateless. The same token authenticates REST requests and the socket handshake. |

## 3. Architecture

```
 Android / iOS app (Expo dev build)
 ├─ REST (JWT) ───────────────►┐
 ├─ Socket.IO (JWT) ──────────►│  Node server
 │   call:invite/accept/...    │  Express: auth, RBAC, listings, chat, rooms, call log
 │   message:new               │  Socket.IO: presence (user:<id> rooms), call signalling
 │                             │  mints short-lived LiveKit join tokens
 │                             └──► MongoDB: users, listings (2dsphere), conversations,
 │                                           messages, calls, GridFS images
 └─ WebRTC media ─────────────► LiveKit SFU (+TURN)
                                  rooms: call-<callId> (1:1), room-<conversationId> (meetings)
```

The server never relays audio or video. It decides **who may talk to whom**, and proves that decision to LiveKit with a signed join token for one specific room. The media then flows device ⇄ LiveKit ⇄ device.

## 4. Calling: how it works

### Flow

1. **Invite.** The caller emits `call:invite {conversationId, kind}`. The server checks:
   - the conversation is a direct chat the caller belongs to;
   - neither side has blocked the other, and the callee has "Accept calls" on;
   - the callee is online (has a connected socket);
   - neither side is already in a call.

   If every check passes, it creates a `Call` document with status `ringing` and sends `call:incoming` to every device of the callee (each socket joins the room `user:<id>`). The caller gets back a LiveKit token for room `call-<callId>` and joins it straight away, so audio starts the instant the callee accepts.
2. **Ring.** The callee's phone shows a full-screen incoming-call screen and vibrates. A 30-second server timer marks the call `missed` if nobody answers.
3. **Accept or reject.** On `call:accept`, the server sets `answeredAt`, tells both users `call:accepted` (which stops ringing on the callee's other devices), and returns the callee's own LiveKit token. On `call:reject`, the call ends as `rejected`.
4. **End.** Either side sends `call:end`. The final status depends on the state: `ended` if it was answered, `missed` if the caller gave up, `rejected` if the callee hung up while it rang. The app also closes the call when the other participant leaves the LiveKit room. This covers a crash or a lost network.
5. **Disconnect.** If a user's last socket drops and they don't reconnect within 10 seconds, their active call is finished. The grace period means a brief network blip doesn't end the call.

### Signalling state machine

```
invite ──► ringing ──accept──► accepted ──end──► ended
              │ reject ──────────────────────► rejected
              │ timeout / caller hangs up / offline ──► missed
```

Every way of finishing a call goes through one `finish()` function. It removes the call from the live map, clears the timer, writes the final status, and emits exactly one `call:ended {callId, status}` to both users. Because there is a single exit path, there are no half-ended calls.

### Why LiveKit, and not peer-to-peer WebRTC

Plain peer-to-peer WebRTC needs its own signalling (offer/answer/ICE), a STUN server, and a TURN relay for the roughly 10–20% of mobile networks where a direct connection fails, such as carrier-grade NAT and strict firewalls. LiveKit bundles TURN and reconnection, and it scales from 1:1 calls to meeting rooms with the same client code. **The app keeps ownership of the product logic:** who can call, ringing, busy, missed, the log and privacy. LiveKit only carries the media.

### Meeting rooms

A meeting room is a group conversation (`type: 'room'`) with a chat. "Join meeting" asks the server for a token to LiveKit room `room-<conversationId>`, and the server issues one only to members. The same call screen renders a video grid for any number of participants.

## 5. Database design (MongoDB)

| Collection | Key fields | Indexes / notes |
|---|---|---|
| `users` | name, email (unique), phone (private), passwordHash, role `buyer\|seller\|broker`, acceptCalls, blocked[] | unique email |
| `listings` | owner → users, title, description, price (INR), areaSqft, address, location (GeoJSON Point `[lng, lat]`), images[] (GridFS ids), status `active\|sold` | `2dsphere` on location (supports "near me" queries), owner |
| `conversations` | type `direct\|room`, members[] → users, listing → listings, title, lastMessage {text, at} | members |
| `messages` | conversation, sender, text, createdAt | conversation |
| `calls` | conversation, caller, callee, kind `audio\|video`, status `ringing\|accepted\|rejected\|missed\|ended`, answeredAt, endedAt | caller, callee (call log). Duration = endedAt − answeredAt |
| `images.files` / `images.chunks` | GridFS bucket for listing photos (≤ 5 MB each, ≤ 8 per listing) | |

A direct conversation is always tied to a listing (buyer ⇄ owner about a plot). That is the only way two strangers can connect.

## 6. Roles, privacy and access control

- **Authentication:** every REST route except register and login needs a Bearer JWT, and so does the Socket.IO handshake. Passwords are hashed with bcrypt. The auth routes are rate-limited (50 per 15 minutes per IP).
- **Roles (RBAC):** `requireRole('seller', 'broker')` guards creating listings and uploading photos, so a buyer gets `403`. The UI hides those actions too, but the server is the real gate.
- **Ownership:** you can only edit or delete a listing you own. The update query filters on `owner`, so a non-owner gets `403` even with a valid listing id.
- **No contact details leak:** the API only ever returns another user as `{id, name, role}` (`publicUser`). Your own email and phone appear only in `/me`.
- **Who can reach whom:** messages, calls and meeting tokens require membership of the conversation. A buyer can only start a conversation from a listing. Meeting rooms can only invite people you already have a direct chat with.
- **User controls:** **Block** stops a user from messaging or calling you. **Accept calls** (in Profile) turns incoming calls off entirely. A blocked or call-disabled callee returns one vague error, "not available for calls", so a caller can't tell they've been blocked.
- **Input validation:** every request body is validated with zod, the body size is capped at 100 kB, search regexes are escaped, and helmet sets secure headers.

## 7. Key decisions

- **Server-side call state machine instead of client-side.** Busy, missed and the call log have to be correct even if a phone dies mid-call, so the server owns the truth and the clients follow events.
- **The caller joins the media room at invite time.** This removes a round-trip at the moment of answer, so the first "hello" isn't cut off.
- **One call screen for 1:1 calls and meetings.** It runs in either "call" or "meeting" mode, so there's less UI to build and fix.
- **Images in GridFS, served by the API.** There's no extra cloud bucket to configure, and that's adequate at prototype scale.
- **Leaflet in a WebView instead of Google Maps.** It needs no API key or billing, and it works the same on both platforms.
- **Development build instead of Expo Go.** WebRTC needs native modules that Expo Go doesn't include.

## 8. Challenges and solutions

| Challenge | Solution |
|---|---|
| Ringing must reach the callee on whatever device they are using | Each socket joins `user:<id>`, and emitting to that room reaches every device the user has. |
| Two people calling each other at the same moment could both pass a busy check | The busy check and the claim in the active-calls map run with no `await` between them, so the Node event loop makes them atomic. |
| A call must not ring forever if the callee ignores it or loses signal | A 30 s server timer marks it `missed`. A disconnect grace of 10 s ends calls for users who really left. |
| Telling a blocked caller "you're blocked" leaks private information | Blocked, blocked-by and calls-off all return the same message. |
| Mongo can't upsert on an array-size match (`members: {$all, $size}`) | Find the existing conversation first, then create one if there's none. |
| Audio routing on phones (earpiece vs speaker, Bluetooth) | LiveKit's `AudioSession` is configured with the communication preset when the call screen opens and stopped when it closes. |
| Photo upload failed with "Unsupported FormDataPart implementation" | Since SDK 52 Expo replaces the global `fetch` with `expo/fetch`, which rejects React Native's `{ uri, type, name }` FormData parts. The upload now uses React Native's `XMLHttpRequest`, which streams the file from its URI. |
| The feed was empty right after login, but fine after a restart | `useFocusEffect` doesn't fire for the first tab when `Stack.Protected` swaps the login screen for the tabs. The feed now loads on mount and listens for later `focus` events. |
| Call buttons were hidden under the Android navigation bar | Expo SDK 58 draws edge to edge. The root stack pads every screen by the bottom safe-area inset. The tab bar and the call screen handle the inset themselves, so they opt out. |
| Incoming-call screen vs. call screen on iOS | The incoming call is a plain overlay, not a `<Modal>`, so tapping Accept never races a closing modal against the native full-screen call screen. |
| The free CARTO basemap started returning "API key required" tiles | Switched to OpenStreetMap's standard tiles. The WebView's `baseUrl` sends the Referer that OSM's tile policy asks for. |

## 9. Testing

`cd server && npm test` runs an integration test against an in-memory MongoDB, with real HTTP requests and real Socket.IO clients. It covers:

- Auth: no token → `401`. Roles: a buyer creating a listing → `403`. Ownership: a non-owner editing → `403`.
- Privacy: user objects in listings never include email or phone. Non-members can't read messages, create rooms with strangers, or get meeting tokens. A blocked user can't message.
- Calls:
  - accept then end → `ended` with a duration;
  - a second call during a call → busy;
  - reject → `rejected`;
  - unanswered → `missed`;
  - a non-member invite and a blocked invite → refused;
  - the call log shows the right statuses.

**On a device:** the app ran on an Android emulator against a local LiveKit server (`livekit-server --dev`). A scripted peer (`server/scripts/test-peer.ts`) played the other user: it handles signalling with a Socket.IO client and media with the LiveKit CLI, which publishes a test video. Flows covered:
- an outgoing video call (answered and hung up);
- incoming calls (accept, decline, and a missed call after the 30 s timeout);
- the call log, chat in both directions, and a listing with a photo and a map pin;
- a meeting room.

That run found the bugs listed in the Challenges table above.

**Against the deployed stack:** two Android emulators, each running the app as a different user, called each other through the Render server and LiveKit Cloud. Flows covered: sign-up with a role, a listing with photos and a map pin, browsing on the list and the map, chat, a video call (accept, camera off, hang-up), a declined audio call, a missed video call, the call log, the "Accept calls" switch, and a meeting room. The demo video is a recording of this run.

## 10. Known limitations

- **Tested on emulators, not on physical phones.** The iOS app builds and launches in the simulator, but iOS calling hasn't been exercised on a device.
- **"Use my location" needs Google Play services on Android**, because expo-location uses the fused location provider. Without it (as on a plain emulator image), the app says so and you tap the map to place the pin instead.
- **Calls ring only while the app is open.** Background ringing needs push notifications plus CallKit (iOS) and ConnectionService (Android). That's the next step for production.
- **Live call state is held in one server process** (a `Map`), so the server must run as a single instance. Moving it to Redis would allow scaling out.
- **The free hosting tier sleeps when idle.** The first request after a pause can take about 30 s, and the app shows a "can't reach server" screen with a retry button while it wakes.
- **Map tiles come from OpenStreetMap's public tile servers.** Their usage policy allows light use with attribution, which is fine for a prototype. Production would need a commercial tile provider or self-hosted tiles.
- **Listing photos are public by URL** (they're marketing content). Chat has no media attachments, read receipts or typing indicators.
- **No end-to-end encryption.** Media is encrypted in transit (DTLS-SRTP) but decrypted at the LiveKit SFU. LiveKit supports E2EE, but it is not enabled here.
