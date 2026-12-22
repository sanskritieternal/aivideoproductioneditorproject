import React, { useEffect, useMemo, useState } from 'react';
import { channelsOf, nextTopics, type Channel } from '../scriptgen/channels.ts';
import { topicTypesOf } from '../scriptgen/topics.ts';
import { EMPTY_SETTINGS, type ScriptGenSettings } from '../scriptgen/types.ts';
import { getScriptGenStore } from '../workspaces/script-generator/useLibrary';
import { reelFromChannel } from './reelChannel.ts';

const SHOWN = 20;

type Props = {
  disabled: boolean;
  /** Changes when a reel of the channel was made, so its topic leaves the list. */
  refresh: number;
  channelId: string;
  topic: string;
  onChannel: (channel: Channel | null) => void;
  onTopic: (topic: string) => void;
};

/** Starts a reel from a channel of the Topics page, and offers the channel's next topics. Shows nothing until there is a channel. */
export const ReelChannelPicker: React.FC<Props> = ({ disabled, refresh, channelId, topic, onChannel, onTopic }) => {
  const [settings, setSettings] = useState<ScriptGenSettings>(EMPTY_SETTINGS);
  useEffect(() => {
    let alive = true;
    getScriptGenStore().getSettings().then((read) => { if (alive) setSettings(read); }).catch(() => { /* without channels the page works as before */ });
    return () => { alive = false; };
  }, [refresh]);
  const channels = useMemo(() => channelsOf(settings), [settings]);
  const channel = channels.find((entry) => entry.id === channelId) ?? null;
  const topics = useMemo(() => (channel ? nextTopics(topicTypesOf(settings), channel).slice(0, SHOWN) : []), [settings, channel]);
  if (!channels.length) return null;
  const notes = channel ? reelFromChannel(channel).notes : [];
  return (
    <div className="flex flex-col gap-2 rounded-md border border-fg/10 p-2 text-xs text-fg-muted" data-testid="reel-channel">
      <label className="flex flex-col gap-1">Channel (sets language, length, shape, voice, captions and music words)
        <select className="app-select" value={channel?.id ?? ''} disabled={disabled} onChange={(event) => onChannel(channels.find((entry) => entry.id === event.target.value) ?? null)} data-testid="reel-channel-select">
          <option value="">No channel</option>
          {channels.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>
      {channel && (
        <label className="flex flex-col gap-1">Next topic of the channel
          <select className="app-select" value={topics.some((row) => row.topic === topic) ? topic : ''} disabled={disabled || !topics.length} onChange={(event) => { if (event.target.value) onTopic(event.target.value); }} data-testid="reel-channel-topic">
            <option value="">{topics.length ? 'Choose a topic, or write your own below' : 'Every topic is used. Add more on the Topics page.'}</option>
            {topics.map((row) => <option key={`${row.typeId}|${row.topic}`} value={row.topic}>{row.topic}</option>)}
          </select>
        </label>
      )}
      {notes.map((note) => <p key={note} className="text-warn">{note}</p>)}
    </div>
  );
};

export default ReelChannelPicker;
