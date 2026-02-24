import { defaultSettings } from './types';
import type { AppSettings, ChatMessage } from './types';

const SETTINGS_KEY = 'zoe-talk-settings-v1';
const HISTORY_KEY = 'zoe-talk-history-v1';

export const loadSettings = (): AppSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    return { ...defaultSettings, ...JSON.parse(raw) } as AppSettings;
  } catch {
    return defaultSettings;
  }
};

export const saveSettings = (settings: AppSettings) => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
};

export const loadHistory = (): ChatMessage[] => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ChatMessage[];
  } catch {
    return [];
  }
};

export const saveHistory = (messages: ChatMessage[]) => {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-100)));
};

