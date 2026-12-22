import React, { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, type FunctionDeclaration } from '@google/genai';
import { decode, encode, decodeAudioData } from '../utils/helpers';
import { recordUsage } from '../utils/usageTracker';
import { geminiClientOptions } from '../services/geminiBaseUrl';
import { EMPTY_LIVE_TEXT, LIVE_DOLLARS_PER_MINUTE, liveConfig, startLiveConversation, type LiveMicrophone, type LiveSession } from '../services/liveConversation';
import { GEMINI_MODEL } from '../data/modelLifecycle';
import { AudioIcon } from './icons';

interface LiveConversationProps {
  apiKeyReady: boolean;
  onClose: () => void;
  directorTools?: FunctionDeclaration[];
  directorToolExecutor?: { [key: string]: Function };
  systemInstruction?: string;
}

type Microphone = LiveMicrophone & { stream: MediaStream; context: AudioContext };

const openMicrophone = async (): Promise<Microphone> => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext({ sampleRate: 16000 });
  return { stream, context, stop: () => { stream.getTracks().forEach((track) => track.stop()); if (context.state !== 'closed') void context.close(); } };
};

const listen = (microphone: Microphone, onSound: (data: string) => void) => {
  const source = microphone.context.createMediaStreamSource(microphone.stream);
  const processor = microphone.context.createScriptProcessor(4096, 1, 1);
  processor.onaudioprocess = (event) => {
    const samples = event.inputBuffer.getChannelData(0);
    onSound(encode(new Uint8Array(Int16Array.from(samples, (value) => Math.max(-1, Math.min(1, value)) * 32767).buffer)));
  };
  source.connect(processor);
  processor.connect(microphone.context.destination);
};

/** Plays the answer's pieces one after the other; `silence` cuts what is still queued. */
const createSpeaker = () => {
  const context = new AudioContext({ sampleRate: 24000 });
  const playing = new Set<AudioBufferSourceNode>();
  let next = 0;
  let queue = Promise.resolve();
  let turn = 0;
  return {
    play: (data: string) => {
      const mine = turn;
      queue = queue.then(async () => {
        if (mine !== turn || context.state === 'closed') return;
        const buffer = await decodeAudioData(decode(data), context, 24000, 1);
        if (mine !== turn) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.addEventListener('ended', () => playing.delete(source));
        next = Math.max(next, context.currentTime);
        source.start(next);
        next += buffer.duration;
        playing.add(source);
      }).catch((error) => console.warn('A piece of the spoken answer could not be played', error));
    },
    silence: () => { turn += 1; next = 0; playing.forEach((source) => source.stop()); playing.clear(); },
    close: () => { if (context.state !== 'closed') void context.close(); },
  };
};

const LiveConversation: React.FC<LiveConversationProps> = ({ onClose, directorTools, directorToolExecutor, systemInstruction }) => {
  const [status, setStatus] = useState<'off' | 'starting' | 'on'>('off');
  const [transcription, setTranscription] = useState(EMPTY_LIVE_TEXT);
  const [error, setError] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const talkRef = useRef<{ stop(): void } | null>(null);
  // The timeline changes while the conversation runs: a tool must act on what is there now.
  const executorRef = useRef(directorToolExecutor);
  executorRef.current = directorToolExecutor;

  useEffect(() => () => talkRef.current?.stop(), []);

  const stop = () => talkRef.current?.stop();

  const start = () => {
    setError(null);
    setTranscription(EMPTY_LIVE_TEXT);
    setStatus('starting');
    const speaker = createSpeaker();
    talkRef.current = startLiveConversation({
      readKey: () => (process.env.API_KEY || localStorage.getItem('gemini_api_key') || '').trim(),
      openMicrophone,
      listen: (microphone, onSound) => listen(microphone as Microphone, onSound),
      connect: async (apiKey, callbacks) => {
        const ai = new GoogleGenAI({ apiKey, httpOptions: { ...geminiClientOptions().httpOptions, apiVersion: 'v1beta' } });
        const request = liveConfig(directorTools, systemInstruction);
        return await ai.live.connect({ ...request, callbacks } as unknown as Parameters<typeof ai.live.connect>[0]) as unknown as LiveSession;
      },
      play: speaker.play,
      silence: speaker.silence,
      runTool: async (name, args) => {
        const tool = executorRef.current?.[name];
        return tool ? await tool(args) : { success: false, message: 'Tool not found' };
      },
      onText: setTranscription,
      onOpen: () => setStatus('on'),
      onTool: setActiveTool,
      onEnd: (reason, minutes) => {
        speaker.close();
        setStatus('off');
        setError(reason || null);
        if (minutes > 0) recordUsage({ provider: 'gemini', model: GEMINI_MODEL.live, kind: 'audio', units: Math.round(minutes * 100) / 100, unitLabel: 'minute', note: 'Live Director Mode' });
      },
    });
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-[60]">
      <div className="bg-card border border-line rounded-2xl shadow-2xl w-full max-w-2xl h-[80vh] flex flex-col">
        <header className="flex items-center justify-between p-4 border-b border-line">
          <div className="flex items-center gap-2">
            <AudioIcon className="w-6 h-6 text-accent" />
            <h2 className="text-xl font-bold">Live Director Mode</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-fg-muted hover:text-fg">&times;</button>
        </header>

        <div className="flex-grow p-4 overflow-y-auto flex flex-col relative">
          <div className="flex-grow space-y-2">
            {transcription.history.map((line, i) => (
                <p key={i} className={`text-sm ${line.startsWith('You:') ? 'text-accent' : 'text-fg'}`}>{line}</p>
            ))}
            {transcription.user && <p className="text-sm text-accent">You: {transcription.user}...</p>}
            {transcription.model && <p className="text-sm text-fg">AI: {transcription.model}...</p>}
          </div>

          {activeTool && (
              <div className="absolute bottom-4 left-0 right-0 flex justify-center">
                  <div className="bg-action text-white px-4 py-2 rounded-full shadow-lg animate-bounce flex items-center gap-2">
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                      Running Action: {activeTool}
                  </div>
              </div>
          )}

          {error && <p role="alert" className="text-danger text-center mt-4">{error}</p>}
        </div>

        <div className="p-4 border-t border-line text-center">
            <button
              onClick={status === 'off' ? start : stop}
              className={`px-6 py-3 font-bold rounded-lg text-white transition-colors flex items-center justify-center gap-2 w-full ${status !== 'off' ? 'bg-danger-fill hover:brightness-110' : 'bg-success-fill hover:brightness-110'}`}
            >
                <div className={`w-3 h-3 rounded-full ${status === 'on' ? 'bg-white animate-pulse' : 'bg-green-200'}`}></div>
                {status === 'on' ? 'Stop Director Mode' : status === 'starting' ? 'Connecting… press to cancel' : 'Start Director Mode'}
            </button>
            <p className="text-xs text-fg-muted mt-2">
                Try saying: "Split this clip", "Mute music", or "Zoom in". Your voice goes to Google Gemini Live: about {(LIVE_DOLLARS_PER_MINUTE * 100).toFixed(1)} US cents a minute at most, on your own key.
            </p>
        </div>
      </div>
    </div>
  );
};

export default LiveConversation;
