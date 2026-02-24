# Zoe Talk (MVP + Phase 2)

Android-first push-to-talk app for chatting with Zoe using OpenClaw + ElevenLabs.

## What it does
- Hold mic button to speak (Web Speech API STT)
- Sends transcript to local bridge (`/api/chat`) and gets OpenClaw reply
- Auto-speaks Zoe reply with ElevenLabs (`/api/tts`)
- Local settings + message history in localStorage
- Optional: mirror replies to hologram endpoint (`http://localhost:8787/api/message`)
- Bearer token auth for bridge API (chat/tts/health/register-device)
- Firebase Cloud Messaging client scaffolding (token registration + foreground handler)
- Capacitor Android wrapper included

## Prereqs
- Node 20+
- OpenClaw installed and running locally
- Android Studio (for APK build)
- ElevenLabs API key
- (Optional) Firebase project for push notifications
- (Optional) Cloudflare account + domain for remote tunnel access

## 1) Configure env vars
Copy `.env.example` to `.env` and fill required values:

```env
ELEVENLABS_API_KEY=your_key_here
ELEVEN_VOICE_ID=21m00Tcm4TlvDq8ikWAM
ELEVEN_MODEL_ID=eleven_multilingual_v2
BRIDGE_PORT=8790

BRIDGE_API_TOKEN=your-strong-random-token
CORS_ORIGIN=http://localhost:5173,https://zoe-talk.yourdomain.com
ALLOW_PUBLIC_HEALTH=false
CHAT_RATE_LIMIT_PER_MIN=30

VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_VAPID_KEY=
```

## 2) Install deps
```bash
npm install
```

## 3) Start bridge server (secure local run)
```bash
npm run bridge
```
Bridge runs at `http://localhost:8790`.

All protected bridge endpoints require:
`Authorization: Bearer <BRIDGE_API_TOKEN>`

App side: open Settings and paste the same token into **API Token**.

## 4) Start web app
In another terminal:
```bash
npm run dev
```

## 5) Cloudflare tunnel setup
Use docs + script under:
- `infra/cloudflare/README.md`
- `infra/cloudflare/config.example.yml`
- `infra/cloudflare/start-tunnel.ps1`

At a minimum:
```powershell
cloudflared tunnel login
cloudflared tunnel create zoe-talk-bridge
cloudflared tunnel route dns zoe-talk-bridge zoe-talk.yourdomain.com
cloudflared tunnel run zoe-talk-bridge
```

## 6) Push notifications setup checklist (FCM baseline)
1. Create Firebase web app and copy web config into `.env` (`VITE_FIREBASE_*`).
2. Generate Web Push certificate key pair and set `VITE_FIREBASE_VAPID_KEY`.
3. In app Settings click **Enable push notifications**.
4. App requests permission, obtains FCM token, and calls bridge `POST /api/register-device`.
5. Bridge stores tokens in-memory for now.

### What is still TODO for real delivery
- Implement `sendPushToDevices()` with Firebase Admin SDK in `server/bridge.js`.
- Provide service account credentials (`GOOGLE_APPLICATION_CREDENTIALS`) and send logic.
- Add durable token storage (DB) and token cleanup.

## 7) Android sync/open
```bash
npm run build
npm run android:sync
npm run android:open
```
Then in Android Studio:
- Build > Build Bundle(s) / APK(s) > Build APK(s)
- Install APK on phone.

## Scripts
- `npm run dev` - web dev server
- `npm run bridge` - local bridge API server
- `npm run build` - typecheck + production build
- `npm run android:sync` - copy web assets into Android
- `npm run android:open` - open Android Studio project
