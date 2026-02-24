import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { defaultSettings } from './lib/types';
import type { AppSettings, ChatMessage } from './lib/types';
import { loadHistory, loadSettings, saveHistory, saveSettings } from './lib/storage';
import { requestPushPermissionAndToken, subscribeForegroundPush } from './lib/push';

declare global {
  interface Window {
    webkitSpeechRecognition?: any;
    SpeechRecognition?: any;
  }
}

const uid = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function App() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState('Checking bridge...');
  const [healthOk, setHealthOk] = useState(false);
  const [micError, setMicError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [sending, setSending] = useState(false);
  const [pushStatus, setPushStatus] = useState('Push not enabled');
  const listRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => saveHistory(messages), [messages]);
  useEffect(() => saveSettings(settings), [settings]);

  useEffect(() => {
    const unsubPromise = subscribeForegroundPush((payload) => {
      console.log('Foreground push payload', payload);
    });
    return () => {
      unsubPromise.then((unsub) => unsub()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const speechSupported = useMemo(
    () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    []
  );

  const authHeaders = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (settings.apiToken.trim()) {
      headers.Authorization = `Bearer ${settings.apiToken.trim()}`;
    }
    return headers;
  };

  const testHealth = async () => {
    try {
      const r = await fetch(`${settings.serverUrl}/api/health`, { headers: authHeaders() });
      if (r.status === 401) {
        setHealthOk(false);
        setStatus('Auth failed: invalid/missing API token');
        return;
      }
      if (!r.ok) throw new Error(`bad:${r.status}`);
      const data = await r.json();
      setHealthOk(Boolean(data.ok));
      setStatus(data.ok ? 'Connected' : 'Bridge unavailable');
    } catch {
      setHealthOk(false);
      setStatus('Bridge offline or blocked by network/CORS');
    }
  };

  useEffect(() => {
    testHealth();
    const t = setInterval(testHealth, 10000);
    return () => clearInterval(t);
  }, [settings.serverUrl, settings.apiToken]);

  const speak = async (text: string) => {
    if (!settings.speakerEnabled || !settings.autoSpeak) return;
    try {
      const r = await fetch(`${settings.serverUrl}/api/tts`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ text }),
      });
      if (!r.ok) return;
      const blob = await r.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.playbackRate = settings.playbackRate;
      await audio.play();
    } catch {
      // ignore
    }
  };

  const sendText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const userMsg: ChatMessage = { id: uid(), role: 'user', text: trimmed, ts: Date.now() };
    setMessages((m) => [...m, userMsg]);
    setInput('');
    setSending(true);
    try {
      const r = await fetch(`${settings.serverUrl}/api/chat`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          text: trimmed,
          sessionId: settings.sessionId,
          hologram: settings.hologramEnabled,
        }),
      });
      if (r.status === 401) throw new Error('auth');
      if (!r.ok) throw new Error('failed');
      const data = await r.json();
      const botMsg: ChatMessage = { id: uid(), role: 'zoe', text: data.reply || '(no reply)', ts: Date.now() };
      setMessages((m) => [...m, botMsg]);
      speak(botMsg.text);
    } catch (err) {
      const msg = err instanceof Error && err.message === 'auth'
        ? '🔒 Unauthorized. Set API Token in Settings.'
        : '⚠️ Bridge unreachable. Check settings/server/network.';
      setMessages((m) => [...m, { id: uid(), role: 'zoe', text: msg, ts: Date.now() }]);
    } finally {
      setSending(false);
    }
  };

  const enablePush = async () => {
    try {
      setPushStatus('Requesting notification permission...');
      const fcmToken = await requestPushPermissionAndToken();

      const registerResponse = await fetch(`${settings.serverUrl}/api/register-device`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ fcmToken }),
      });

      if (registerResponse.status === 401) {
        setPushStatus('Auth failed while registering device token.');
        return;
      }
      if (!registerResponse.ok) {
        setPushStatus('Failed to register device token on bridge.');
        return;
      }

      setSettings((s) => ({ ...s, pushToken: fcmToken }));
      setPushStatus('Push enabled successfully.');
    } catch (error) {
      setPushStatus(error instanceof Error ? error.message : 'Failed to enable push');
    }
  };

  const startListening = () => {
    setMicError('');
    if (!speechSupported) {
      setMicError('Speech recognition is not supported on this device/browser.');
      return;
    }
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new Rec();
    recognitionRef.current = rec;
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript);
    };
    rec.onerror = (event: any) => {
      if (event.error === 'not-allowed') {
        setMicError('Microphone permission denied. Please allow mic access in browser/app settings.');
      } else {
        setMicError(`Mic error: ${event.error}`);
      }
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);
    rec.start();
    setIsListening(true);
  };

  const stopListening = () => {
    if (!recognitionRef.current) return;
    recognitionRef.current.stop();
    setIsListening(false);
    setTimeout(() => {
      if (input.trim()) sendText(input);
    }, 200);
  };

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Zoe Talk</h1>
          <small>{status}</small>
        </div>
        <div className={`dot ${healthOk ? 'ok' : 'bad'}`} />
      </header>

      <div className="messages" ref={listRef}>
        {messages.map((m) => (
          <div key={m.id} className={`row ${m.role}`}>
            <div className="bubble">{m.text}</div>
          </div>
        ))}
      </div>

      {micError && <div className="error">{micError}</div>}

      <div className="dock">
        <button
          className={`mic ${isListening ? 'listening' : ''}`}
          onMouseDown={startListening}
          onMouseUp={stopListening}
          onTouchStart={startListening}
          onTouchEnd={stopListening}
        >
          🎤
        </button>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type if needed..." />
        <button onClick={() => sendText(input)} disabled={sending}>Send</button>
      </div>

      <div className="mini">
        <button onClick={() => setSettings((s) => ({ ...s, autoSpeak: !s.autoSpeak }))}>
          {settings.autoSpeak ? '🔊 Auto Speak ON' : '🔇 Auto Speak OFF'}
        </button>
        <button onClick={() => setShowSettings((v) => !v)}>⚙️ Settings</button>
      </div>

      {showSettings && (
        <div className="settings">
          <h3>Settings</h3>
          <label>Bridge URL<input value={settings.serverUrl} onChange={(e) => setSettings({ ...settings, serverUrl: e.target.value })} /></label>
          <label>OpenClaw Session ID<input value={settings.sessionId} onChange={(e) => setSettings({ ...settings, sessionId: e.target.value })} /></label>
          <label>API Token<input type="password" value={settings.apiToken} onChange={(e) => setSettings({ ...settings, apiToken: e.target.value })} /></label>
          <label>Playback Speed<input type="number" min="0.5" max="1.5" step="0.1" value={settings.playbackRate} onChange={(e) => setSettings({ ...settings, playbackRate: Number(e.target.value) || 1 })} /></label>
          <label><input type="checkbox" checked={settings.hologramEnabled} onChange={(e) => setSettings({ ...settings, hologramEnabled: e.target.checked })} /> Also send reply to hologram</label>
          <button onClick={testHealth}>Test connection</button>
          <button onClick={enablePush}>Enable push notifications</button>
          <small>{pushStatus}</small>
          <small>Push token: {settings.pushToken ? `${settings.pushToken.slice(0, 16)}...${settings.pushToken.slice(-8)}` : 'not set'}</small>
          <button onClick={() => setSettings(defaultSettings)}>Reset defaults</button>
        </div>
      )}
    </div>
  );
}

export default App;
