/**
 * A picture for a cast member, made from the Cast step (APP-1140). Until now the Cast step could only take a picture from a file, and the pictures
 * of a series cast first appeared in Project work after "Send". The words are the member's own: the face or the look, the fixed words of the first
 * look, and the series' visual style. The model is the picture model of the series Setup (a custom endpoint such as VEO Studio, or Gemini).
 */
import { LOCK_PARTS, type CastMember, type Series } from './types.ts';

const KIND_WORDS: Record<CastMember['kind'], string> = {
  character: 'Character reference picture, one person, full figure, neutral standing pose, plain light background, no text',
  place: 'Establishing reference picture of one place, no people, no text',
  prop: 'Reference picture of one object, centred, plain light background, no text',
};

/** The prompt for one member's picture. Never includes the facts that are "true in the whole story but not sent to picture models". */
export const castPicturePrompt = (series: Pick<Series, 'setup'>, member: CastMember): string => {
  const look = member.looks[0];
  const locks = look ? LOCK_PARTS.map((part) => look[part]?.trim() ?? '').filter(Boolean) : [];
  const parts = [
    KIND_WORDS[member.kind],
    `${member.name}: ${member.description.trim() || (member.kind === 'character' ? 'a person' : 'no description yet')}`,
    ...(locks.length ? [`Fixed look: ${locks.join('; ')}`] : []),
    series.setup?.filmLook?.trim() ? `Style: ${series.setup.filmLook.trim()}` : '',
  ];
  return parts.filter(Boolean).join('. ');
};

/** The aspect of a reference picture: a person is tall, a place is wide, a thing is square. */
export const castPictureAspect = (kind: CastMember['kind']): string => (kind === 'character' ? '3:4' : kind === 'place' ? '16:9' : '1:1');
