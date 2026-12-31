/**
 * AI Director, AI blockout and the way to the World page: tools the
 * Classic tab had (plan 110). Director and blockout cost provider credits.
 */
import React, { useRef, useState, useSyncExternalStore } from 'react';
import { Box, Sparkles } from 'lucide-react';
import type { MediaItem } from '../../types';
import { setDesignBus } from '../../setdesign/bus.ts';
import { addGeneratedModel } from '../../setdesign/addGeneratedModel.ts';
import { BLOCKOUT_ENGINES, buildBlockout } from '../../setdesign/blockout.ts';
import { runDirector, type DirectorMessage } from '../../setdesign/director.ts';

// The talk and the running jobs stay when another tab is shown.
let chat: { messages: DirectorMessage[]; status: string; busy: boolean; building: boolean } = { messages: [], status: '', busy: false, building: false };
const listeners = new Set<() => void>();
const set = (next: Partial<typeof chat>) => { chat = { ...chat, ...next }; listeners.forEach((listener) => listener()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = () => chat;

const hasDirectorKey = () => {
  try { return !!(localStorage.getItem('gemini_api_key') || localStorage.getItem('replicate_api_key')); } catch { return false; }
};

/** Used by the panel and by the agent tool; throws when it cannot run or fails. */
export const directFromAgent = async (prompt: string, addMedia?: (item: MediaItem) => void) => {
  const text = prompt.trim();
  if (!text) throw new Error('Empty instruction.');
  if (!hasDirectorKey()) throw new Error('Add a Gemini or Replicate API key to enable AI Director.');
  if (chat.busy) throw new Error('The director is still working on the last instruction.');
  const history = chat.messages;
  set({ busy: true, messages: [...history, { id: `user-${Date.now()}`, role: 'user', text }] });
  try {
    const reply = await runDirector(text, history, { addMedia, status: (status) => set({ status }) });
    set({ status: '', messages: [...chat.messages, { id: `assistant-${Date.now()}`, role: 'assistant', text: reply }] });
    return reply;
  } catch (error) {
    set({ status: 'Director error.', messages: [...chat.messages, { id: `assistant-${Date.now()}`, role: 'assistant', text: 'Director error.' }] });
    throw error;
  } finally {
    set({ busy: false });
  }
};

const stop = (event: React.KeyboardEvent) => event.stopPropagation();

type Props = {
  images: Array<{ id: string; url: string; label: string }>;
  apiKeyReady?: boolean;
  addMedia?: (item: MediaItem) => void;
  onMessage: (message: string) => void;
};

const AiToolsPanel: React.FC<Props> = ({ images, apiKeyReady, addMedia, onMessage }) => {
  const talk = useSyncExternalStore(subscribe, read);
  const [instruction, setInstruction] = useState('');
  const [image, setImage] = useState('');
  const [hint, setHint] = useState('');
  const [engine, setEngine] = useState<string>(BLOCKOUT_ENGINES[0].id);
  const [lowPoly, setLowPoly] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const readImage = (file: File | undefined) => {
    if (!file?.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const direct = () => {
    if (apiKeyReady === false) { onMessage('Add API keys in Settings to enable AI Director.'); return; }
    directFromAgent(instruction, addMedia).then(() => setInstruction('')).catch((error) => onMessage(error instanceof Error ? error.message : String(error)));
  };

  const build = async () => {
    if (!image.trim()) { onMessage('Add a reference image first (upload, URL, or pick from the project).'); return; }
    if (apiKeyReady === false) { onMessage('Connect API keys to generate 3D assets.'); return; }
    set({ building: true });
    const label = BLOCKOUT_ENGINES.find((entry) => entry.id === engine)?.label || engine;
    onMessage(`Building 3D blockout with ${label}…`);
    try {
      const startedFor = setDesignBus.projectKey();
      const name = hint.trim() || 'blockout';
      const made = await buildBlockout({ image: image.trim(), engine, name, prompt: hint.trim() || undefined, lowPoly });
      const added = await addGeneratedModel({ startedFor, media: [made.media as unknown as MediaItem], addMedia, object: { url: made.meshUrl, format: 'glb', name: made.media.name || name, mediaId: made.media.id } });
      onMessage(added ? `${label} ready. Mesh added to the set and saved to Media.` : 'The mesh was saved with the project that asked for it.');
    } catch (error) {
      onMessage(error instanceof Error ? error.message : '3D blockout failed.');
    } finally {
      set({ building: false });
    }
  };

  return (
    <>
      <div className="sdx-left__section" data-automation-id="setdesign-director">
        <div className="sdx-left__title"><Sparkles size={14} /> AI Director</div>
        {talk.messages.slice(-6).map((message) => <div key={message.id} className={message.role === 'user' ? 'sdx-prompt' : 'sdx-note'}>{message.text}</div>)}
        <textarea className="sdx-input" aria-label="Instruction for the AI Director" rows={3} style={{ width: '100%', height: 56, resize: 'vertical' }} placeholder="Add a bar counter and two stools" value={instruction} onKeyDown={stop} onChange={(event) => setInstruction(event.target.value)} data-automation-id="setdesign-director-input" />
        <button type="button" className="sdx-btn" disabled={talk.busy || !instruction.trim()} onClick={direct} data-automation-id="setdesign-director-run">{talk.busy ? 'Working…' : 'Direct (uses credits)'}</button>
        {talk.status && <div className="sdx-note">{talk.status}</div>}
      </div>
      <div className="sdx-left__section" data-automation-id="setdesign-blockout" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); readImage(event.dataTransfer.files?.[0]); }}>
        <div className="sdx-left__title"><Box size={14} /> AI blockout</div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => { readImage(event.target.files?.[0]); event.currentTarget.value = ''; }} />
        <button type="button" className="sdx-btn" onClick={() => fileRef.current?.click()} data-automation-id="setdesign-blockout-upload">Upload or drop a picture</button>
        <input className="sdx-input" aria-label="Reference picture address" placeholder="https://… or pick below" value={image.startsWith('data:') ? '' : image} onKeyDown={stop} onChange={(event) => setImage(event.target.value)} data-automation-id="setdesign-blockout-url" />
        {images.length > 0 && (
          <select aria-label="Project picture" className="sdx-select" style={{ width: '100%' }} value={images.some((entry) => entry.url === image) ? image : ''} onChange={(event) => setImage(event.target.value)} data-automation-id="setdesign-blockout-picture">
            <option value="">Pick a project picture</option>
            {images.map((entry) => <option key={entry.id} value={entry.url}>{entry.label}</option>)}
          </select>
        )}
        {image && <img className="sdx-thumb" src={image} alt="Reference for the blockout" />}
        <select aria-label="Engine" className="sdx-select" style={{ width: '100%' }} value={engine} onChange={(event) => setEngine(event.target.value)} data-automation-id="setdesign-blockout-engine">
          {BLOCKOUT_ENGINES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
        <div className="sdx-note">{BLOCKOUT_ENGINES.find((entry) => entry.id === engine)?.hint}</div>
        {engine === 'hunyuan3d-v3' && <label className="sdx-check"><input type="checkbox" checked={lowPoly} onChange={(event) => setLowPoly(event.target.checked)} /> Low poly</label>}
        <input className="sdx-input" aria-label="Name or hint" placeholder="Name or hint (optional)" value={hint} onKeyDown={stop} onChange={(event) => setHint(event.target.value)} />
        <button type="button" className="sdx-btn sdx-btn--primary" disabled={talk.building} onClick={() => void build()} data-automation-id="setdesign-blockout-build">{talk.building ? 'Building blockout…' : 'Build 3D blockout (uses credits)'}</button>
      </div>
      <div className="sdx-left__section">
        <div className="sdx-left__title">World</div>
        <div className="sdx-note">World Labs worlds are made on the World page; send the result to Set Design from there.</div>
        <button type="button" className="sdx-btn" onClick={() => void setDesignBus.callAction('openWorldPage', {})} data-automation-id="setdesign-open-world">Open the World page</button>
      </div>
    </>
  );
};

export default AiToolsPanel;
