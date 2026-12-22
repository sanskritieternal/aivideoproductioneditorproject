import React, { useEffect, useMemo, useState } from 'react';
import { nextTopics, type Channel } from '../../scriptgen/channels.ts';
import type { TopicRow, TopicType } from '../../scriptgen/topics.ts';

const SHOWN = 5;

type Props = {
  channels: Channel[];
  channel: Channel | null;
  /** One line about the chosen channel (niche, length, language ...). */
  summary: string;
  topicTypes: TopicType[];
  busy: boolean;
  /** The type new ideas are added to, or null when the channel has more than one and none is chosen in the Type list. */
  ideaType: TopicType | null;
  ai: { available: boolean; reason?: string };
  onChoose: (id: string) => void;
  onNew: () => void;
  onEdit: () => void;
  onUse: (row: TopicRow) => void;
  onHide: (row: TopicRow) => void;
  onIdeas: (type: TopicType) => void;
};

/** The channel picker of the Topics page and, with a channel chosen, the topics it has not used yet. */
export const ChannelStrip: React.FC<Props> = ({ channels, channel, summary, topicTypes, busy, ideaType, ai, onChoose, onNew, onEdit, onUse, onHide, onIdeas }) => {
  const [from, setFrom] = useState(0);
  const topics = useMemo(() => (channel ? nextTopics(topicTypes, channel) : []), [topicTypes, channel]);
  useEffect(() => { setFrom(0); }, [channel?.id]);
  const start = from < topics.length ? from : 0;
  const shown = topics.slice(start, start + SHOWN);
  return (
    <section className="sg-card" aria-label="Channel" data-testid="channel-strip">
      <div className="sg-editor__head">
        <label className="sg-field"><span className="sg-field__label">Channel</span>
          <select className="sg-input" aria-label="Channel" value={channel?.id ?? ''} onChange={(event) => onChoose(event.target.value)}>
            <option value="">No channel</option>
            {channels.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <div className="sg-actions">
          {channel && <button type="button" className="app-button app-secondary" onClick={onEdit}>Edit channel</button>}
          <button type="button" className="app-button app-secondary" onClick={onNew}>New channel</button>
        </div>
      </div>
      {!channel && <p className="sg-hint">{channels.length ? 'Choose a channel and every new film starts with its look, voice, characters, music and length.' : 'Do you make films for a channel? Describe it once, and every new film starts with its look, voice, characters, music and length.'}</p>}
      {channel && (
        <>
          <p className="sg-hint">{summary}</p>
          <h3>Next topics for {channel.name}</h3>
          {shown.length > 0 ? (
            <div className="sg-table-wrap">
              <table className="sg-table" aria-label={`Next topics for ${channel.name}`}>
                <tbody>
                  {shown.map((row) => (
                    <tr key={`${row.typeId}|${row.topic}`}>
                      <td>{row.topic} <span className="sg-hint">· {row.type}</span></td>
                      <td className="sg-row-actions">
                        <button type="button" className="app-button app-primary" aria-label={`Use ${row.topic}`} onClick={() => onUse(row)}>Use</button>
                        <button type="button" className="app-button app-secondary" aria-label={`Do not suggest ${row.topic} again`} title="Do not suggest this topic for this channel again. It stays in the topic list." onClick={() => onHide(row)}>Not for me</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="sg-notice" role="status">This channel has used every topic of its types. Add topics below, choose more types with "Edit channel", or ask for new ideas.</p>}
          <div className="sg-actions">
            {topics.length > SHOWN && <button type="button" className="app-button app-secondary" onClick={() => setFrom(start + SHOWN < topics.length ? start + SHOWN : 0)}>Show others</button>}
            <button type="button" className="app-button app-secondary" disabled={busy || !ai.available || !ideaType} title={!ai.available ? ai.reason : ideaType ? `New topics for this channel, added to "${ideaType.name}"` : 'Choose a type in the Type list below first'} onClick={() => { if (ideaType) onIdeas(ideaType); }}>
              {busy ? 'Asking…' : ideaType ? `Ask AI for more in "${ideaType.name}"` : 'Ask AI for more'}
            </button>
          </div>
          <p className="sg-hint">{topics.length} topic{topics.length === 1 ? '' : 's'} not used by this channel yet. The list is free. "Ask AI for more" uses your text model{ideaType ? '' : '; choose a type in the Type list below first'}.</p>
        </>
      )}
    </section>
  );
};

export default ChannelStrip;
