// ElevenLabs Text to Dialogue: several voices speak one conversation in one recording, so they react to each other (plan 103, IMP-04).
// Request as in ElevenLabs' API reference, read 2026-12-22: POST /v1/text-to-dialogue, inputs [{ text, voice_id }], model_id, at most 10 voices;
// kept to 2,000 characters a request. The answer is the sound itself. Pure code (fetch and the key are passed in). Not run with a real key yet.
import { ELEVENLABS_API_BASE } from './elevenLabsClone.ts';
import { providerKeyHint } from './providerKeyHint.ts';

export type DialogueTurn = { text: string; voiceId: string };
export const DIALOGUE_LIMIT = 2_000;
export const DIALOGUE_VOICES = 10;
export const DIALOGUE_MODEL = 'eleven_v3';

/** Why this conversation cannot be spoken in one recording, or null. */
export const dialogueProblem = (turns: DialogueTurn[]): string | null => {
  const spoken = turns.filter((turn) => turn.text.trim());
  if (new Set(spoken.map((turn) => turn.voiceId)).size < 2) return 'A conversation needs at least two different ElevenLabs voices. Give each speaker a voice of their own.';
  if (spoken.some((turn) => !turn.voiceId.trim())) return 'A speaker has no ElevenLabs voice yet.';
  if (new Set(spoken.map((turn) => turn.voiceId)).size > DIALOGUE_VOICES) return `ElevenLabs takes at most ${DIALOGUE_VOICES} voices in one conversation.`;
  const long = spoken.find((turn) => turn.text.length > DIALOGUE_LIMIT);
  return long ? `One line is longer than ${DIALOGUE_LIMIT.toLocaleString('en-US')} characters. Split it into two.` : null;
};

/** The conversation in parts of at most the limit, cut only between turns. */
export const dialogueParts = (turns: DialogueTurn[], limit = DIALOGUE_LIMIT): DialogueTurn[][] => {
  const parts: DialogueTurn[][] = [];
  let size = 0;
  for (const turn of turns.filter((entry) => entry.text.trim())) {
    if (!parts.length || size + turn.text.length > limit) { parts.push([]); size = 0; }
    parts[parts.length - 1].push(turn);
    size += turn.text.length;
  }
  return parts;
};

export const dialogueBody = (turns: DialogueTurn[], modelId = DIALOGUE_MODEL) => ({
  inputs: turns.map((turn) => ({ text: turn.text.trim(), voice_id: turn.voiceId.trim() })),
  model_id: modelId,
});

/** Speaks the conversation; one sound file for each part, in order. */
export const speakDialogue = async (turns: DialogueTurn[], options: { apiKey: string; modelId?: string; fetchImpl?: typeof fetch; onPart?: (done: number, total: number) => void }): Promise<Blob[]> => {
  const problem = dialogueProblem(turns);
  if (problem) throw new Error(problem);
  const key = options.apiKey.trim();
  if (!key) throw new Error('No ElevenLabs key is saved on this computer. Add it in Settings, AI providers.');
  const parts = dialogueParts(turns);
  const files: Blob[] = [];
  for (const part of parts) {
    options.onPart?.(files.length, parts.length);
    const response = await (options.fetchImpl ?? fetch)(`${ELEVENLABS_API_BASE}/text-to-dialogue?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(dialogueBody(part, options.modelId)),
      signal: AbortSignal.timeout(300_000),
    });
    if (!response.ok) throw new Error(`ElevenLabs dialogue error (${response.status}): ${(await response.text().catch(() => '')).slice(0, 300) || response.statusText}${providerKeyHint('ElevenLabs', key, response.status)}`);
    const file = await response.blob();
    if (!file.size) throw new Error('ElevenLabs answered without any sound.');
    files.push(file);
  }
  return files;
};
