import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';

dotenv.config();
const app = express();
const run = promisify(exec);
const PORT = Number(process.env.BRIDGE_PORT || 8790);
const ELEVEN_MODEL_ID = process.env.ELEVEN_MODEL_ID || 'eleven_multilingual_v2';
const ELEVEN_VOICE_ID = process.env.ELEVEN_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
const BRIDGE_API_TOKEN = process.env.BRIDGE_API_TOKEN || '';
const ALLOW_PUBLIC_HEALTH = String(process.env.ALLOW_PUBLIC_HEALTH || '').toLowerCase() === 'true';
const CHAT_RATE_LIMIT_PER_MIN = Number(process.env.CHAT_RATE_LIMIT_PER_MIN || 30);
const deviceRegistry = new Set();

const parseOrigins = (raw) => {
  if (!raw) return ['*'];
  return raw
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
};

const allowedOrigins = parseOrigins(process.env.CORS_ORIGIN);
app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '1mb' }));

const rateBuckets = new Map();
const getClientIp = (req) => {
  const xfwd = req.headers['x-forwarded-for'];
  if (typeof xfwd === 'string' && xfwd.length) return xfwd.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

const applyChatRateLimit = (req, res, next) => {
  const now = Date.now();
  const windowMs = 60_000;
  const ip = getClientIp(req);
  const bucket = rateBuckets.get(ip);

  if (!bucket || now - bucket.windowStart >= windowMs) {
    rateBuckets.set(ip, { windowStart: now, count: 1 });
    return next();
  }

  if (bucket.count >= CHAT_RATE_LIMIT_PER_MIN) {
    return res.status(429).json({ error: 'rate_limit_exceeded', message: 'Too many chat requests, retry in a minute.' });
  }

  bucket.count += 1;
  return next();
};

const parseBearer = (req) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice('Bearer '.length).trim();
};

const requireAuth = (req, res, next) => {
  if (!BRIDGE_API_TOKEN) {
    return res.status(500).json({ error: 'bridge_api_token_not_configured' });
  }
  const token = parseBearer(req);
  if (!token || token !== BRIDGE_API_TOKEN) {
    return res.status(401).json({ error: 'unauthorized', message: 'Missing or invalid bearer token.' });
  }
  return next();
};

const parseAssistantReply = (raw) => {
  try {
    const lines = raw.trim().split(/\r?\n/).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i].trim();
      if (!line.startsWith('{')) continue;
      const obj = JSON.parse(line);
      const txt = obj?.output?.text || obj?.assistant?.text || obj?.message?.text || obj?.text;
      if (txt) return String(txt);
    }
  } catch {}
  return raw.trim();
};

/**
 * TODO: implement Firebase Admin SDK send logic.
 *
 * Planned production setup:
 * 1) Create Firebase service account with Cloud Messaging permissions.
 * 2) Set GOOGLE_APPLICATION_CREDENTIALS to the service-account JSON path.
 * 3) Use firebase-admin messaging().sendEachForMulticast(...) with tokens from deviceRegistry.
 */
export async function sendPushToDevices(title, body) {
  console.log(`sendPushToDevices stub -> title="${title}" body="${body}" registeredDevices=${deviceRegistry.size}`);
}

app.get('/api/health', ALLOW_PUBLIC_HEALTH ? (_req, _res, next) => next() : requireAuth, async (_req, res) => {
  try {
    await run('openclaw gateway status');
    res.json({ ok: true, mode: 'local-bridge' });
  } catch {
    res.status(503).json({ ok: false, mode: 'local-bridge' });
  }
});

app.post('/api/chat', requireAuth, applyChatRateLimit, async (req, res) => {
  const { text, sessionId, hologram } = req.body || {};
  if (!text || typeof text !== 'string') return res.status(400).json({ error: 'text required' });
  const cmd = sessionId
    ? `openclaw agent --session-id "${sessionId}" --message "${text.replace(/"/g, '\\"')}" --json`
    : `openclaw agent --message "${text.replace(/"/g, '\\"')}" --json`;

  try {
    const { stdout, stderr } = await run(cmd, { maxBuffer: 1024 * 1024 });
    const reply = parseAssistantReply(stdout || stderr || '');

    if (hologram) {
      fetch('http://localhost:8787/api/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: reply }),
      }).catch(() => {});
    }

    res.json({ reply });
  } catch (error) {
    res.status(500).json({ error: 'openclaw call failed', details: error?.message || 'unknown' });
  }
});

app.post('/api/tts', requireAuth, async (req, res) => {
  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: 'text required' });
  if (!process.env.ELEVENLABS_API_KEY) return res.status(500).json({ error: 'ELEVENLABS_API_KEY missing' });

  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_VOICE_ID}`, {
      method: 'POST',
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        model_id: ELEVEN_MODEL_ID,
        voice_settings: { stability: 0.4, similarity_boost: 0.8 },
      }),
    });

    if (!r.ok) {
      const msg = await r.text();
      return res.status(500).json({ error: msg || 'tts failed' });
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    const buf = Buffer.from(await r.arrayBuffer());
    res.send(buf);
  } catch (e) {
    res.status(500).json({ error: e?.message || 'tts exception' });
  }
});

app.post('/api/register-device', requireAuth, (req, res) => {
  const { fcmToken } = req.body || {};
  if (!fcmToken || typeof fcmToken !== 'string') {
    return res.status(400).json({ error: 'fcmToken required' });
  }
  deviceRegistry.add(fcmToken);
  return res.json({ ok: true, registeredDevices: deviceRegistry.size });
});

app.listen(PORT, () => console.log(`Zoe Talk bridge listening on http://localhost:${PORT}`));
