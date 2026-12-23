import React, { useEffect, useState } from 'react';
import { registerReviewWindow, type ReviewEntry, type ReviewRequest } from '../services/wordRulesGate.ts';
import { restoreWordLists } from '../services/wordRulesStore.ts';

/** The original prompt with the listed words marked. */
const Marked: React.FC<{ entry: ReviewEntry }> = ({ entry }) => {
  const words = entry.matches.map((match) => match.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).sort((a, b) => b.length - a.length);
  const parts = entry.original.split(new RegExp(`(${words.join('|')})`, 'giu'));
  return <p className="word-review__prompt">{parts.map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part))}</p>;
};

const Changes: React.FC<{ entry: ReviewEntry }> = ({ entry }) => (
  <span>
    {entry.matches.map((match, index) => (
      <React.Fragment key={match.find}>
        {index > 0 && ', '}
        {match.replace
          ? <><del className="word-review__del">{match.find}</del> <ins className="word-review__ins">{match.replace}</ins></>
          : <><mark>{match.find}</mark> (no replacement: sent as written)</>}
      </React.Fragment>
    ))}
  </span>
);

const OneShot: React.FC<{ request: Extract<ReviewRequest, { kind: 'one' }>; close: () => void }> = ({ request, close }) => {
  const [text, setText] = useState(request.entry.changed);
  const answer = (value: Parameters<typeof request.answer>[0]) => { close(); request.answer(value); };
  return (
    <>
      <h2 className="app-confirm__title">{request.entry.label}: check the changes before sending</h2>
      <p className="app-confirm__message"><Changes entry={request.entry} /></p>
      <strong className="word-review__label">Your prompt</strong>
      <Marked entry={request.entry} />
      <label className="word-review__label" htmlFor="word-review-text">Will be sent (you can edit it)</label>
      <textarea id="word-review-text" className="app-confirm__input" rows={7} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="app-confirm__actions">
        <button type="button" className="app-button app-secondary" onClick={() => answer(null)}>Cancel</button>
        <button type="button" className="app-button app-secondary" onClick={() => answer({ decision: 'original', text: request.entry.original })}>Send my original</button>
        <button type="button" className="app-button app-primary" disabled={!text.trim()} onClick={() => answer({ decision: 'changed', text })}>Send changed</button>
      </div>
    </>
  );
};

const Batch: React.FC<{ request: Extract<ReviewRequest, { kind: 'batch' }>; close: () => void }> = ({ request, close }) => {
  const [ticked, setTicked] = useState<string[]>(request.entries.map((entry) => entry.key));
  const answer = (value: string[] | null) => { close(); request.answer(value); };
  return (
    <>
      <h2 className="app-confirm__title">{request.total} to make, {request.entries.length} with listed words</h2>
      <p className="app-confirm__message">Ticked: the changed prompt is sent. Not ticked: your own words are sent.</p>
      <ul className="word-review__list">
        {request.entries.map((entry) => (
          <li key={entry.key}>
            <label>
              <input type="checkbox" checked={ticked.includes(entry.key)} onChange={(event) => setTicked((list) => (event.target.checked ? [...list, entry.key] : list.filter((key) => key !== entry.key)))} />
              <span><strong>{entry.label}</strong> <Changes entry={entry} /></span>
            </label>
          </li>
        ))}
      </ul>
      <div className="app-confirm__actions">
        <button type="button" className="app-button app-secondary" onClick={() => answer(null)}>Cancel</button>
        <button type="button" className="app-button app-primary" onClick={() => answer(ticked)}>Start {request.total}</button>
      </div>
    </>
  );
};

/** The word rules review window (plan 105). Mounted once, beside the app's other dialogs. */
const WordReviewHost: React.FC = () => {
  const [requests, setRequests] = useState<Array<ReviewRequest & { id: number }>>([]);
  useEffect(() => {
    let id = 0;
    void restoreWordLists();
    return registerReviewWindow((request) => setRequests((list) => [...list, { ...request, id: (id += 1) }]));
  }, []);
  const request = requests[0];
  if (!request) return null;
  const close = () => setRequests((list) => list.slice(1));
  return (
    <div className="app-confirm__backdrop">
      <div className="app-confirm word-review" role="dialog" aria-modal="true" aria-label="Word rules" data-automation-id="word-review">
        {request.kind === 'one' ? <OneShot key={request.id} request={request} close={close} /> : <Batch key={request.id} request={request} close={close} />}
      </div>
    </div>
  );
};

export default WordReviewHost;
