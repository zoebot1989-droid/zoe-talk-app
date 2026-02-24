export type Role = 'user' | 'zoe';

export interface ChatMessage {
  id: string;
  role: Role;
  text: string;
  ts: number;
}

export interface AppSettings {
  serverUrl: string;
  sessionId: string;
  apiToken: string;
  autoSpeak: boolean;
  speakerEnabled: boolean;
  playbackRate: number;
  hologramEnabled: boolean;
  pushToken: string;
}

export const defaultSettings: AppSettings = {
  serverUrl: 'http://localhost:8790',
  sessionId: '',
  apiToken: '',
  autoSpeak: true,
  speakerEnabled: true,
  playbackRate: 1,
  hologramEnabled: false,
  pushToken: '',
};
