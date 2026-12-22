import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PriceLine } from '../components/PriceLine';
import { notify } from '../services/appDialogs';
import { priceText } from '../services/priceLine';
import type { ReferenceItem, StoryBible } from '../types';
import { LONGEST_MESSAGE, withScriptLine } from './characterChat';
import { chatStore, ownVoice, speakLine, textRoute } from './characterChatApp';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type Props = { character: ReferenceItem; bible: StoryBible; onScript: (script: string) => void };

/** A small chat on the character card. It answers as the character; only "Save to script" changes the project. */
const CharacterChatPanel: React.FC<Props> = ({ character, bible, onScript }) => {
  const store = chatStore();
  const chat = useSyncExternalStore(store.subscribe, () => store.get(character.id));
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [speaking, setSpeaking] = useState('');
  const player = useRef<HTMLAudioElement | null>(null);
  const spoken = useRef(new Map<string, string>());
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => { player.current?.pause(); }, []);
  useEffect(() => { if (open && endRef.current) endRef.current.scrollTop = endRef.current.scrollHeight; }, [chat.turns.length, open]);

  const name = character.name || 'this character';
  const route = open ? textRoute() : null;
  const voice = open ? ownVoice(character) : null;

  const send = async () => {
    const message = text;
    setText('');
    try { await store.send(character, bible, message); } catch { setText((now) => now || message); }
  };
  const save = (turnId: string, line: string) => {
    onScript(withScriptLine(bible.script, name, line));
    store.markSaved(character.id, turnId);
    notify(`The line is now at the end of the script.`, { tone: 'success', key: 'character-chat' });
  };
  const speak = async (turnId: string, line: string) => {
    if (!voice?.ready) return;
    setSpeaking(turnId);
    try {
      const key = `${turnId}|${voice.label}`;
      if (!spoken.current.has(key)) spoken.current.set(key, (await speakLine(character, line)).url);
      player.current?.pause();
      player.current = new Audio(spoken.current.get(key));
      await player.current.play();
    } catch (error) { notify(messageOf(error), { tone: 'warning', key: 'character-chat' }); } finally { setSpeaking(''); }
  };

  return (
    <details className="rounded border border-line bg-panel p-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-xs font-semibold text-fg">Talk to {name}</summary>
      {open && route && voice && (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-[11px] text-fg-muted">Test how {name} speaks. The chat does not change your story and is not saved.</p>
          {chat.turns.length > 0 && (
            <div ref={endRef} className="flex max-h-72 flex-col gap-2 overflow-y-auto" role="log" aria-label={`Chat with ${name}`} tabIndex={0}>
              {chat.turns.map((turn) => (
                <div key={turn.id} className={`rounded p-2 text-xs text-fg ${turn.who === 'you' ? 'ml-6 bg-card' : 'mr-6 border border-line'}`}>
                  <span className="block text-[11px] font-semibold text-fg-muted">{turn.who === 'you' ? 'You' : name}</span>
                  <p className="whitespace-pre-wrap">{turn.text}</p>
                  {turn.who === 'character' && (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <button type="button" className="app-button app-quiet text-[11px]" disabled={chat.savedIds.includes(turn.id)} onClick={() => save(turn.id, turn.text)}>{chat.savedIds.includes(turn.id) ? 'Saved to script' : 'Save to script'}</button>
                      {voice.ready && <button type="button" className="app-button app-quiet text-[11px]" disabled={Boolean(speaking)} title={priceText(voice.price(turn.text))} onClick={() => void speak(turn.id, turn.text)}>{speaking === turn.id ? 'Speaking…' : 'Speak'}</button>}
                      {voice.ready && voice.paid && <span className="text-[11px] text-fg-muted"><PriceLine ask={voice.price(turn.text)} /></span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {chat.error && <p className="text-[11px] text-danger" role="alert">{chat.error}</p>}
          <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <textarea className="app-input min-w-0 flex-1 text-xs" rows={2} maxLength={LONGEST_MESSAGE} value={text} aria-label={`Say something to ${name}`} placeholder={`Say something to ${name}`}
              onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!chat.busy && route.ready && text.trim()) void send(); } }} />
            <button type="submit" className="app-button app-secondary text-xs" disabled={chat.busy || !route.ready || !text.trim()}>{chat.busy ? 'Thinking…' : 'Send'}</button>
          </form>
          <p className="text-[11px] text-fg-muted">{route.label}, for each answer. <PriceLine ask={route.price} /></p>
          {!route.ready && <p className="text-[11px] text-warn">{route.reason}</p>}
          {voice.ready ? <p className="text-[11px] text-fg-muted">Speaks with {voice.label}.</p> : <p className="text-[11px] text-fg-muted">To hear the answers, choose a voice for {name}. {voice.reason}</p>}
          {chat.turns.length > 0 && <button type="button" className="app-button app-quiet self-start text-[11px]" disabled={chat.busy} onClick={() => store.clear(character.id)}>Clear the chat</button>}
        </div>
      )}
    </details>
  );
};

export default CharacterChatPanel;
