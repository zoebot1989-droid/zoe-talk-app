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

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const parseAssistantReply = (raw: string) => {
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

app.get('/api/health', async (_req, res) => {
  try {
    await run('openclaw gateway status');
    res.json({ ok: true, mode: 'local-bridge' });
  } catch {
    res.status(503).json({ ok: false, mode: 'local-bridge' });
  }
});

app.post('/api/chat', async (req, res) => {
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

app.post('/api/tts', async (req, res) => {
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

app.listen(PORT, () => console.log(`Zoe Talk bridge listening on http://localhost:${PORT}`));

