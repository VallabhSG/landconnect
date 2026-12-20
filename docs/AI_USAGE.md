# AI tools usage

The assignment encouraged AI tools. This page sets out how they were used.

## Tool

**Claude Code** (Anthropic's coding agent, Claude Opus model), running in my terminal against this repository. No other AI tools were used.

## What AI did

- **Planning:** turned the assignment brief into a written plan before any code. The plan covered the architecture diagram, the call flow, privacy rules, a day-by-day schedule, and a priority order in case time ran short.
- **Code:** wrote most of the first drafts:
  - the Express/Socket.IO server;
  - the call-signalling state machine;
  - the Mongo models;
  - the Expo screens;
  - the Leaflet map page.
- **Tests:** wrote the integration test (`server/test/api.test.ts`) covering roles, ownership, privacy and every call transition.
- **Tooling:** set up the native Android and iOS builds (JDK, Android SDK, CocoaPods) and a local LiveKit and MongoDB setup for testing without cloud accounts.
- **Debugging:** worked through build and dependency issues. Examples:
  - a Mongo upsert that can't match on array size;
  - peer-dependency conflicts after the Expo SDK 58 upgrade;
  - an auth middleware that accidentally guarded every route mounted after it.
- **Testing on emulators:** drove Android emulators with adb. First one emulator against a scripted peer, then two emulators each signed in as a different user. Found and fixed the bugs listed below.
- **Demo video:** recorded the demo on those emulators (the taps were scripted) and edited it.
- **Docs:** drafted this file, the README, `TECHNICAL.md` and the submission email.

## What I did

- **Made the product and architecture decisions:**
  - LiveKit for media, with our own signalling, rather than raw peer-to-peer WebRTC or a hosted calling SDK;
  - which devices to test on;
  - what to cut if time ran short (priority: auth → calling → listings → chat → map → rooms → privacy controls → polish).
- **Reviewed the plan before any code was written, and the code at each milestone.**
- **Set up and deployed the hosting** on my own accounts: MongoDB Atlas, LiveKit Cloud and Render.
- **Reviewed the docs and sent the submission.**

## How the AI's output was checked

Code that type-checks and passes tests can still be wrong on a phone, so each layer was checked separately:

1. **Server: an integration test** (`npm test`). It drives the real HTTP API and real Socket.IO clients against an in-memory MongoDB. It covers every role and privacy rule, and every call state.
2. **App: end-to-end on an Android emulator** against a local LiveKit server. A scripted peer played the other user. This run found five bugs that neither the type-checker nor the tests could see:
   - photo upload broken by Expo's new `fetch`;
   - an empty feed after login;
   - call buttons hidden under the Android navigation bar;
   - CARTO map tiles that had started requiring an API key;
   - an unhandled error when the phone's location is off.

   Separately, reviewing the code before the run caught a likely iOS problem: the incoming-call modal racing the call screen. The fixes are in the git history and in the Challenges table of `TECHNICAL.md`.
3. **The deployed stack:** two Android emulators called each other through the hosted server and LiveKit Cloud, covering a video call accepted and hung up, an audio call declined, a missed call, chat and a meeting room. This run is also what the demo video shows. It has not been tested on physical phones yet.

## How I worked with it

I treated the AI like a fast pair-programmer. I described the goal and the constraints, read what it produced, and asked "why" until I could explain each piece myself. I can walk through any file in this repository, and in particular the call flow in `server/src/calls.ts` and `app/src/app/call.tsx`.
