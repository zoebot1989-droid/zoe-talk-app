# Zoe Talk (MVP)

Android-first push-to-talk app for chatting with Zoe using OpenClaw + ElevenLabs.

## What it does
- Hold mic button to speak (Web Speech API STT)
- Sends transcript to local bridge (`/api/chat`) and gets OpenClaw reply
- Auto-speaks Zoe reply with ElevenLabs (`/api/tts`)
- Local settings + message history in localStorage
- Optional: mirror replies to hologram endpoint (`http://localhost:8787/api/message`)
- Capacitor Android wrapper included

## Prereqs
- Node 20+
- OpenClaw installed and running locally
- Android Studio (for APK build)
- ElevenLabs API key

## 1) Set env vars
Create `.env` in project root:

```env
ELEVENLABS_API_KEY=your_key_here
ELEVEN_VOICE_ID=21m00Tcm4TlvDq8ikWAM
ELEVEN_MODEL_ID=eleven_multilingual_v2
BRIDGE_PORT=8790
```

## 2) Install deps
```bash
npm install
```

## 3) Start bridge server
```bash
npm run bridge
```
Bridge runs at `http://localhost:8790`.

## 4) Start web app
In another terminal:
```bash
npm run dev
```
Open Vite URL on phone/browser on same network if needed.

## 5) Android sync/open
```bash
npm run build
npm run android:sync
npm run android:open
```
Then in Android Studio:
- Build > Build Bundle(s) / APK(s) > Build APK(s)
- Install APK on phone.

## Notes
- `sessionId` is configurable in Settings. If omitted, bridge uses default OpenClaw session.
- For off-home-network use, set Settings > Bridge URL to your tunnel URL (Cloudflare/ngrok) that forwards to bridge.

## Scripts
- `npm run dev` - web dev server
- `npm run bridge` - local bridge API server
- `npm run build` - typecheck + production build
- `npm run android:sync` - copy web assets into Android
- `npm run android:open` - open Android Studio project
