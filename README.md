# LandConnect

A prototype land marketplace for buyers, sellers and brokers, with a WhatsApp-style interface. Users browse land on a list or a map, list their own plots with photos and a map pin, and chat, call and meet in-app without sharing phone numbers.

**The key feature is in-app audio and video calling.** It supports ringing, accept, decline, hang-up, missed calls, a busy signal and a call log, plus multi-person meeting rooms.

| | |
|---|---|
| App | React Native (Expo SDK 58, TypeScript, Expo Router) |
| Backend | Node.js, Express 5, Socket.IO, MongoDB (Mongoose) |
| Calls | LiveKit (WebRTC SFU with TURN) for media, plus our own Socket.IO signalling for ringing and call state |
| Maps | Leaflet with OpenStreetMap data in a WebView (no API key) |

The design, database schema, decisions and limitations are in [docs/TECHNICAL.md](docs/TECHNICAL.md).

## Try it

- **Android APK:** download `landconnect.apk` from the [latest release](https://github.com/VallabhSG/landconnect/releases/latest). It talks to the hosted server (Render free tier, MongoDB Atlas, LiveKit Cloud), so it works as soon as it's installed. The first request after the server has been idle can take about 30 s while it wakes.
- **To try a call:** install it on two Android phones. Sign up as a buyer on one and a seller on the other. The seller posts a listing, then the buyer opens it and taps **Audio call** or **Video call**.

## Repository layout

```
server/   Express + Socket.IO API (src/), one integration test (test/)
app/      Expo app; routes in app/src/app, shared code in app/src/lib and app/src/components
docs/     Technical write-up and AI-usage summary
```

## Run it locally

You need Node 22.18 or newer, a MongoDB connection string (Atlas free tier works), and a LiveKit Cloud project (free tier).

### 1. Server

```sh
cd server
cp .env.example .env      # fill in MONGODB_URI, JWT_SECRET, LIVEKIT_URL/API_KEY/API_SECRET
npm install
npm run dev               # http://localhost:4000, check /health
npm test                  # API + call-signalling test with an in-memory MongoDB
```

**No cloud accounts?** Run both services on your machine instead:

```sh
brew install livekit                     # LiveKit server
livekit-server --dev --bind 0.0.0.0 --node-ip <your-LAN-IP>
# server/.env: LIVEKIT_URL=ws://<your-LAN-IP>:7880  LIVEKIT_API_KEY=devkey  LIVEKIT_API_SECRET=secret
#              MONGODB_URI=mongodb://127.0.0.1:27017/landconnect (any local MongoDB)
```

### 2. App

The app uses native WebRTC modules, so it runs as a **development build**, not in Expo Go.

```sh
cd app
npm install
echo "EXPO_PUBLIC_API_URL=http://<your-computer's-LAN-IP>:4000" > .env
npx expo run:android      # needs a JDK 17 and the Android SDK, with a phone attached over USB
npx expo run:ios --device # needs Xcode and an Apple team for signing
```

Run the app on two devices and sign up as two different users, for example a buyer and a seller. To test a call:
1. The seller adds a listing.
2. The buyer opens it and taps **Video call**.
3. The seller's phone rings. They accept, and both sides are connected.

### Testing calls with one device

`server/scripts/test-peer.ts` plays a second user: a seller called Ravi with a listing. It answers your calls after 3 s and can also call you. It uses the [LiveKit CLI](https://github.com/livekit/livekit-cli) (`brew install livekit-cli`) for media.

```sh
cd server
node --env-file=.env scripts/test-peer.ts listen         # then open Ravi's listing in the app and call
node --env-file=.env scripts/test-peer.ts call video     # Ravi calls you (after you've chatted once)
# Android emulators can't decode the CLI's default H.264 demo video. Give it VP8 instead:
ffmpeg -f lavfi -i testsrc=size=480x640:rate=15 -t 120 -c:v libvpx -b:v 400k demo.ivf
DEMO_VIDEO=$PWD/demo.ivf node --env-file=.env scripts/test-peer.ts listen
```

### Android APK

```sh
cd app
EXPO_PUBLIC_API_URL=https://<deployed-server> npx expo prebuild -p android
cd android && ./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk
```

## Photo credits

The demo listing photos live only in the hosted database and the demo video, not in this repository. They come from Wikimedia Commons under CC BY-SA 4.0: [Satheesh Sankaran](https://commons.wikimedia.org/wiki/File:Beautiful_farmland_landscape_in_Bangalore.jpg), Timothy A. Gonsalves ([1](https://commons.wikimedia.org/wiki/File:Rural_Road_North_Doddegowdana_Koppalu_Aug24_A7CR_02327.jpg), [2](https://commons.wikimedia.org/wiki/File:Rose_Areca_Doddegaudana_Koppalu_Mandya_Aug24_A7CR_02156.jpg)) and [Nanditha Gogate, WELL Labs](https://commons.wikimedia.org/wiki/File:Water_flowing_from_an_irrigation_pipe_into_agricultural_farmland_in_Raichur,_Karnataka,_India.jpg).

## License

All rights reserved. The code is public for evaluation only: you may read it and run it to assess the work, but not use, copy or deploy it without written permission. See [LICENSE](LICENSE).
