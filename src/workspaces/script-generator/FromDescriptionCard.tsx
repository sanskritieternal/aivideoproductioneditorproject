import React from 'react';
import type { Run } from '../../scriptgen/types.ts';

/** "From your description": what the model took from the words that started the run, what came from the niche's default setup, and what could not be used. */
export const FromDescriptionCard: React.FC<{ run: Run }> = ({ run }) => {
  const record = run.fromDescription;
  if (!record) return null;
  return (
    <section className="sg-card" aria-label="From your description">
      <div className="sg-editor__head"><h2>From your description</h2></div>
      <p className="sg-hint">The film was started from these words. Check what the app understood below, and change anything in the brief before you approve it.</p>
      <blockquote className="sg-notice" style={{ margin: 0 }}>{record.text}</blockquote>
      <p><strong>Understood from your words:</strong> {record.understood.join(' · ') || 'only the topic'}.</p>
      {record.fromDefault.length > 0 && <p className="sg-hint"><strong>Not in your words, so from the niche's default setup:</strong> {record.fromDefault.join(', ')}.</p>}
      {record.ignored.length > 0 && <p className="sg-warning" role="status"><strong>Not understood, left out:</strong> {record.ignored.join('; ')}.</p>}
    </section>
  );
};

export default FromDescriptionCard;
