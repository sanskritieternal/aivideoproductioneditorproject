/** The real services behind the character chat: the text model from Settings, and the character's own saved voice. */
import { textRoute } from '../clipping/clippingApp';
import { generateTextWithGemini3Pro } from '../services/geminiService';
import type { PriceAsk } from '../services/priceLine';
import { resolveVoice, type VoiceCharacter } from '../services/resolveVoice';
import { settingsVoiceDefault, speakResolved } from '../services/speakResolved';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { engineIsPaid, type VoiceEngine } from '../services/voiceStudio';
import type { MediaItem, UsageProvider } from '../types';
import { createChatStore, type ChatStore } from './characterChat';

const pay = (provider: string) => {
  const decision = checkSpend({ items: 1, provider });
  if (!decision.ok) throw new Error(decision.reason);
  recordSpend({ items: 1, provider });
};
let store: ChatStore | null = null;
export const chatStore = (): ChatStore => (store ??= createChatStore({
  askText: async (prompt) => {
    const route = textRoute();
    if (!route.ready) throw new Error(route.reason || 'Choose a text model in Settings.');
    return generateTextWithGemini3Pro(prompt);
  },
  spend: () => { const route = textRoute(); if (route.ready && !route.free) pay(route.provider); },
  newId: () => `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
}));
export { textRoute };

const PRICED: Record<string, UsageProvider> = { elevenlabs: 'elevenlabs', sarvam: 'sarvam', gemini: 'gemini' };
/** The character's own voice, or why it cannot speak. Another voice is never used in its place. */
export const ownVoice = (character: VoiceCharacter) => {
  const resolved = resolveVoice({ character, defaults: settingsVoiceDefault() });
  if (resolved.source !== 'character' || resolved.via !== 'engine') return { ready: false as const, reason: resolved.notes[0] ?? 'No voice is chosen.' };
  const engine = resolved.settings.engine as VoiceEngine;
  const paid = engineIsPaid(engine);
  const price = (text: string): PriceAsk => (paid ? { provider: PRICED[engine] ?? 'unknown', kind: 'audio', units: text.length / 1000 } : { free: 'Free voice.' });
  return { ready: true as const, label: resolved.label, paid, engine, resolved, price };
};
export const speakLine = async (character: VoiceCharacter, text: string): Promise<MediaItem> => {
  const voice = ownVoice(character);
  if (!voice.ready) throw new Error(voice.reason);
  if (voice.paid) pay(PRICED[voice.engine] ?? voice.engine);
  return speakResolved(text, voice.resolved);
};
