import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AudioIcon, MagicWandIcon, MessageIcon, XIcon } from './icons';

interface FloatingActionButtonProps {
  onAssistantClick: () => void;
  onLiveClick: () => void;
  showLiveAction?: boolean;
  /** The open page: the menu closes when it changes. */
  page?: string;
}

const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  onAssistantClick,
  onLiveClick,
  showLiveAction = true,
  page,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // The top bar has a place for it (plan 106, G4); without one it floats as before.
  useEffect(() => {
    const found = document.getElementById('ai-tools-slot');
    if (found !== slot) setSlot(found);
  });
  useEffect(() => setIsOpen(false), [page]);
  useEffect(() => {
    if (!isOpen) return undefined;
    const onDown = (event: MouseEvent) => { if (root.current && !root.current.contains(event.target as Node)) setIsOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [isOpen]);

  const dock = (
    <div ref={root} className={`ai-tool-dock ${slot ? 'ai-tool-dock--docked' : ''} ${isOpen ? 'ai-tool-dock--open' : ''}`}>
      <div className="ai-tool-dock__panel">
        {isOpen && (
          <div className="ai-tool-dock__menu" role="menu" aria-label="AI tools">
            <button
              type="button"
              onClick={() => { onAssistantClick(); setIsOpen(false); }}
              className="ai-tool-dock__item"
              title="AI Assistant"
            >
              <MessageIcon className="ai-tool-dock__item-icon" />
              <span>
                <strong>Ask AI</strong>
                <small>Text assistant</small>
              </span>
            </button>
            {showLiveAction && (
              <button
                type="button"
                onClick={() => { onLiveClick(); setIsOpen(false); }}
                className="ai-tool-dock__item"
                title="Live Conversation"
              >
                <AudioIcon className="ai-tool-dock__item-icon" />
                <span>
                  <strong>Live</strong>
                  <small>Voice session</small>
                </span>
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="ai-tool-dock__trigger"
          aria-label={isOpen ? 'Close AI tools' : 'Open AI tools'}
          aria-expanded={isOpen}
        >
          {isOpen ? <XIcon className="ai-tool-dock__trigger-icon" /> : <MagicWandIcon className="ai-tool-dock__trigger-icon" />}
          <span>
            <strong>AI Tools</strong>
            <small>{isOpen ? 'Close menu' : 'Assistant and live'}</small>
          </span>
        </button>
      </div>
    </div>
  );
  return slot ? createPortal(dock, slot) : dock;
};

export default FloatingActionButton;
