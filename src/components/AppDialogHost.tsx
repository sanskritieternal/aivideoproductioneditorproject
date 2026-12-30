import React, { useEffect, useRef, useState } from 'react';
import {
  NOTICE_AUTO_DISMISS_MS,
  answerConfirmation,
  dismissNotice,
  subscribeDialogs,
  type AppDialogState,
  type AppNotice,
} from '../services/appDialogs';
import { XIcon } from './icons';

const TONE_LABELS: Record<AppNotice['tone'], string> = {
  info: 'Notice',
  success: 'Done',
  warning: 'Check this',
  error: 'Problem',
};

const NoticeCard: React.FC<{ notice: AppNotice }> = ({ notice }) => {
  useEffect(() => {
    if (notice.sticky) return undefined;
    const timer = window.setTimeout(() => dismissNotice(notice.id), NOTICE_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [notice.id, notice.sticky, notice.createdAt]);

  return (
    <div className={`app-notice app-notice--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <div className="app-notice__body">
        <span className="app-notice__tone">{TONE_LABELS[notice.tone]}</span>
        <p className="app-notice__message">{notice.message}</p>
        {notice.actions.length > 0 && (
          <div className="app-notice__actions">
            {notice.actions.map((action) => (
              <button
                key={action.label}
                type="button"
                className="app-button app-secondary text-xs"
                onClick={() => {
                  dismissNotice(notice.id);
                  action.onSelect();
                }}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="app-notice__close" aria-label="Dismiss" onClick={() => dismissNotice(notice.id)}>
        <XIcon className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

/**
 * Renders the app's own notices and yes/no questions. Mounted once at the app
 * root. Nothing here blocks the page, so agent tool calls keep answering while
 * a question is open.
 */
const AppDialogHost: React.FC = () => {
  const [state, setState] = useState<AppDialogState>({ notices: [], confirmations: [] });
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [answer, setAnswer] = useState('');

  useEffect(() => subscribeDialogs(setState), []);

  const current = state.confirmations[0] || null;
  const currentId = current?.id || null;

  useEffect(() => {
    if (!currentId) return undefined;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAnswer(current?.input?.defaultValue ?? '');
    if (current?.input) {
      // Wait for the field to hold the default text, then select it so typing replaces it.
      window.requestAnimationFrame(() => { inputRef.current?.focus(); inputRef.current?.select(); });
    } else {
      // Enter by habit must not delete anything: a question about removing something starts on Cancel.
      (current?.danger ? cancelButtonRef : confirmButtonRef).current?.focus();
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        answerConfirmation(currentId, false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      const target = returnFocusRef.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [currentId]);

  return (
    <>
      {state.notices.length > 0 && (
        <div className="app-notices" aria-live="polite">
          {state.notices.map((notice) => <NoticeCard key={notice.id} notice={notice} />)}
        </div>
      )}
      {current && (
        <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) answerConfirmation(current.id, false); }}>
          <div className="app-confirm" role={current.input ? 'dialog' : 'alertdialog'} aria-modal="true" aria-labelledby="app-confirm-title" aria-describedby="app-confirm-message">
            <h2 id="app-confirm-title" className="app-confirm__title">{current.title || (current.input ? 'Enter a value' : 'Please confirm')}</h2>
            <p id="app-confirm-message" className="app-confirm__message">{current.message}</p>
            {current.input && (
              <input
                ref={inputRef}
                className="app-confirm__input"
                type="text"
                value={answer}
                placeholder={current.input.placeholder}
                aria-labelledby="app-confirm-message"
                onChange={(event) => setAnswer(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    answerConfirmation(current.id, true, answer);
                  }
                }}
              />
            )}
            {state.confirmations.length > 1 && (
              <p className="app-confirm__queue">{state.confirmations.length - 1} more question{state.confirmations.length === 2 ? '' : 's'} after this one.</p>
            )}
            <div className="app-confirm__actions">
              <button ref={cancelButtonRef} type="button" className="app-button app-secondary" onClick={() => answerConfirmation(current.id, false)}>
                {current.cancelLabel}
              </button>
              {current.extraLabel && (
                <button type="button" className="app-button app-secondary" onClick={() => answerConfirmation(current.id, true, 'extra')}>
                  {current.extraLabel}
                </button>
              )}
              <button
                ref={confirmButtonRef}
                type="button"
                className={`app-button ${current.danger ? 'app-confirm__danger' : 'app-primary'}`}
                onClick={() => answerConfirmation(current.id, true, current.input ? answer : undefined)}
              >
                {current.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AppDialogHost;
