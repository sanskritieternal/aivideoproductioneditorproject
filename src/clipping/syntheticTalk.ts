/** A made-up talk of any length with exact word times, for the tests: sentences of 4 to 14 words, pauses, and three planted moments. */
import type { ClipWord } from './clipTypes.ts';

export const PLANTED = [
  { at: 724, text: 'I lost everything in one week. The landlord changed the lock on a Monday. By Friday my own suppliers would not pick up the phone. So I sat in the empty shop and wrote down every mistake. That list became the plan for the second shop.' },
  { at: 1670, text: 'Nobody tells you this about rent. The number on the paper is never the number you pay. Ask for the last three bills before you sign. I saved a full year of money with that one question.' },
  { at: 3300, text: 'My father said no and he was right. He had seen the same idea fail in our street twice. He asked me who would come on a rainy day. I had no answer so I changed the whole idea.' },
];

const VOCABULARY = 'river market window copper garden winter ticket morning engine paper village kitchen signal bridge harvest teacher letter station blanket mirror orange hammer music planet'.split(' ');

export const syntheticTalk = (seconds: number, seed = 7): ClipWord[] => {
  let state = seed;
  const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const words: ClipWord[] = [];
  let at = 0.4;
  const say = (sentence: string) => {
    for (const text of sentence.split(' ')) {
      const length = 0.16 + text.length * 0.035;
      words.push({ text, start: Math.round(at * 1000) / 1000, end: Math.round((at + length) * 1000) / 1000 });
      at += length + 0.05 + random() * 0.06;
    }
    at += 0.25 + random() * 0.5;
  };
  const planted = [...PLANTED];
  let n = 0;
  while (at < seconds - 12) {
    if (planted.length && at >= planted[0].at) { planted.shift()!.text.split(/(?<=\.) /).forEach(say); continue; }
    const count = 4 + Math.floor(random() * 11);
    const picked = Array.from({ length: count }, () => VOCABULARY[Math.floor(random() * VOCABULARY.length)]);
    // A number makes every filler sentence its own, so a join in the wrong place would show.
    picked[0] = `Part${n}`;
    n += 1;
    say(`${picked.join(' ')}.`);
  }
  return words;
};
