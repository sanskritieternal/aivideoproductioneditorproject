/**
 * One spoken conversation with Gemini Live (plan 103, FIX-07; aistudio.google.com/docs/live-api, read 2026-12-23).
 * The key is looked for before the microphone opens, and whatever ends the session (Stop, an error, the server, closing the window while it is
 * still connecting) goes through one `end`, which always switches the microphone off.
 * The browser parts are passed in, so the order of events can be tested without a microphone or a network.
 */
import { GEMINI_MODEL } from '../data/modelLifecycle.ts';

/** Google's price for a minute of listening ($0.005) and a minute of speaking ($0.018): the most a minute of conversation costs. */
export const LIVE_DOLLARS_PER_MINUTE = 0.023;

export type LiveText = { user: string; model: string; history: string[] };
export const EMPTY_LIVE_TEXT: LiveText = { user: '', model: '', history: [] };

/** The transcript arrives in pieces. A piece that repeats what is there already (the whole line so far) takes its place. */
export const addPiece = (soFar: string, piece: string | undefined): string => (!piece ? soFar : soFar && piece.startsWith(soFar) ? piece : soFar + piece);

export const finishTurn = (text: LiveText): LiveText => ({
  user: '', model: '',
  history: [...text.history, ...(text.user.trim() ? [`You: ${text.user.trim()}`] : []), ...(text.model.trim() ? [`AI: ${text.model.trim()}`] : [])],
});

type ServerMessage = {
  serverContent?: { inputTranscription?: { text?: string }; outputTranscription?: { text?: string }; turnComplete?: boolean; interrupted?: boolean; modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> } };
  toolCall?: { functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> };
  goAway?: unknown;
};
export type LiveSession = { close(): void; sendRealtimeInput(input: unknown): void; sendToolResponse(input: unknown): void };
export type LiveMicrophone = { stop(): void };

export type LiveDeps = {
  readKey(): string;
  openMicrophone(): Promise<LiveMicrophone>;
  /** Starts sending sound; called once the session is open. */
  listen(microphone: LiveMicrophone, onSound: (base64Pcm: string) => void): void;
  connect(key: string, callbacks: { onopen(): void; onmessage(message: ServerMessage): void; onerror(event: { message?: string }): void; onclose(event: { code?: number; reason?: string }): void }): Promise<LiveSession>;
  play(base64Pcm: string): void;
  /** Cuts the answer that is being spoken. */
  silence(): void;
  runTool?(name: string, args: Record<string, unknown>): Promise<unknown>;
  onText(update: (text: LiveText) => LiveText): void;
  onOpen(): void;
  onTool(name: string | null): void;
  /** Called exactly once. `error` is empty after a normal stop. */
  onEnd(error: string, minutes: number): void;
  now?(): number;
};

const microphoneError = (error: unknown): string => {
  const name = (error as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The microphone is blocked. Allow it for this app in the Windows or macOS privacy settings, then start again.';
  if (name === 'NotFoundError') return 'No microphone was found. Connect one, then start again.';
  if (name === 'NotReadableError') return 'The microphone is in use by another program. Close that program, then start again.';
  return `The microphone could not be opened: ${error instanceof Error ? error.message : String(error)}`;
};

export const startLiveConversation = (deps: LiveDeps): { stop(): void } => {
  const now = deps.now ?? Date.now;
  let ended = false;
  let openedAt: number | null = null;
  let microphone: LiveMicrophone | null = null;
  let session: LiveSession | null = null;
  let warning = '';

  const end = (error = '') => {
    if (ended) return;
    ended = true;
    microphone?.stop();
    deps.silence();
    try { session?.close(); } catch { /* it is closed already */ }
    deps.onTool(null);
    deps.onEnd(error, openedAt !== null ? (now() - openedAt) / 60_000 : 0);
  };

  const onMessage = async (message: ServerMessage) => {
    if (ended) return;
    const content = message.serverContent;
    if (content?.inputTranscription?.text) deps.onText((text) => ({ ...text, user: addPiece(text.user, content.inputTranscription?.text) }));
    if (content?.outputTranscription?.text) deps.onText((text) => ({ ...text, model: addPiece(text.model, content.outputTranscription?.text) }));
    if (content?.interrupted) deps.silence();
    for (const part of content?.modelTurn?.parts ?? []) if (part.inlineData?.data) deps.play(part.inlineData.data);
    if (content?.turnComplete) deps.onText(finishTurn);
    if (message.goAway) warning = 'Google ended the session: one conversation can last about 15 minutes. Press Start to go on.';
    for (const call of message.toolCall?.functionCalls ?? []) {
      const name = call.name ?? '';
      deps.onTool(name);
      let result: unknown;
      try { result = deps.runTool ? await deps.runTool(name, call.args ?? {}) : { success: false, message: 'Tool not found' }; }
      catch (error) { result = { success: false, message: error instanceof Error ? error.message : String(error) }; }
      deps.onTool(null);
      if (ended) return;
      session?.sendToolResponse({ functionResponses: [{ id: call.id, name, response: { result } }] });
    }
  };

  void (async () => {
    const key = deps.readKey();
    if (!key) return end('Add your Google Gemini key in Settings → AI providers first. The microphone was not opened.');
    try { microphone = await deps.openMicrophone(); }
    catch (error) { return end(microphoneError(error)); }
    if (ended) return microphone.stop();
    let opened = false;
    const listen = () => {
      if (ended || !opened || !session || !microphone) return;
      deps.onOpen();
      deps.listen(microphone, (data) => { if (!ended) session?.sendRealtimeInput({ audio: { data, mimeType: 'audio/pcm;rate=16000' } }); });
    };
    try {
      const connected = await deps.connect(key, {
        onopen: () => { opened = true; openedAt = now(); listen(); },
        onmessage: (message) => { onMessage(message).catch((error) => end(`The conversation stopped: ${error instanceof Error ? error.message : String(error)}`)); },
        onerror: (event) => end(`The connection to Google failed${event?.message ? `: ${event.message}` : '.'}`),
        onclose: (event) => end(warning || (event?.code && event.code !== 1000 ? `Google closed the connection${event.reason ? `: ${event.reason}` : ` (code ${event.code})`}` : '')),
      });
      if (ended) { try { connected.close(); } catch { /* closed */ } return; }
      session = connected;
      listen();
    } catch (error) { end(`The conversation could not start: ${error instanceof Error ? error.message : String(error)}`); }
  })();

  return { stop: () => end() };
};

export const liveConfig = (tools: unknown[] | undefined, systemInstruction: string | undefined) => ({
  model: GEMINI_MODEL.live,
  config: {
    responseModalities: ['AUDIO'],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    ...(tools?.length ? { tools: [{ functionDeclarations: tools }] } : {}),
    systemInstruction: systemInstruction || 'You are a video editor assistant. Help the user edit their timeline.',
  },
});
