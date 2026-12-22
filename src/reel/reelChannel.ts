import { narratorOwnProfile } from '../services/narratorVoice.ts';
import { languageCode, type Channel } from '../scriptgen/channels.ts';
import { REEL_FORMATS, REEL_LANGUAGES, REEL_LENGTHS, type ReelFormatId, type ReelLanguageId } from './reelTypes.ts';

/** What Reel Maker takes from a channel (ADD-13). A missing key means: leave the page as it is. */
export type ReelChannelChoices = {
  language?: ReelLanguageId;
  lengthSec?: number;
  format?: ReelFormatId;
  /** An Edge voice of the channel's language. */
  voice?: string;
  captionsOn: boolean;
  captionStyleId?: string;
  music?: string;
  audience?: string;
  /** Tone, audience and what to keep out, for the script writer. */
  scriptNotes: string;
  /** What of the channel does not fit a reel, in plain words. */
  notes: string[];
};

export const reelFromChannel = (channel: Channel): ReelChannelChoices => {
  const notes: string[] = [];
  const code = languageCode(channel.language);
  const language = REEL_LANGUAGES.find((entry) => entry.id === code)?.id;
  if (!language) notes.push(`Reel Maker cannot make reels in ${channel.language}. Choose another language.`);
  const seconds = Number(channel.lengthSeconds) || 0;
  const longest = REEL_LENGTHS[REEL_LENGTHS.length - 1];
  if (seconds > longest) notes.push(`The channel's films are ${seconds} seconds long. A reel is at most ${longest} seconds, so the length was left as it is.`);
  const lengthSec = seconds && seconds <= longest ? REEL_LENGTHS.reduce<number>((best, entry) => (Math.abs(entry - seconds) < Math.abs(best - seconds) ? entry : best), REEL_LENGTHS[0]) : undefined;
  const profile = narratorOwnProfile(channel.narrator);
  const voice = language && profile?.engine === 'edge' && profile.voice.toLowerCase().startsWith(`${language}-`) ? profile.voice : undefined;
  if (profile && !voice && language) notes.push('The channel\'s narrator is not a free voice of this language. Choose a voice below.');
  return {
    ...(language ? { language } : {}), ...(lengthSec ? { lengthSec } : {}),
    ...(channel.aspectRatio in REEL_FORMATS ? { format: channel.aspectRatio as ReelFormatId } : {}),
    ...(voice ? { voice } : {}), captionsOn: channel.captionsOn, ...(channel.captionStyleId ? { captionStyleId: channel.captionStyleId } : {}),
    ...(channel.music ? { music: channel.music } : {}), ...(channel.audience ? { audience: channel.audience } : {}),
    scriptNotes: [
      channel.tone ? `Tone: ${channel.tone}.` : '', channel.audience ? `Audience: ${channel.audience}` : '', channel.mustAvoid ? `Keep out: ${channel.mustAvoid}` : '',
      channel.madeForKids ? 'The reel is for children: nothing frightening, violent or unsafe to copy.' : '',
    ].filter(Boolean).join(' '),
    notes,
  };
};
