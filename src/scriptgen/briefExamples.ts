/**
 * One short example under each free-text box of the brief, so a first-time user sees what a good answer looks like.
 * The example follows the niche: a cartoon shows a cartoon, a documentary niche shows a documentary. A niche that is not
 * listed (a niche of your own, or General) uses the general examples.
 */

export type ExampleFamily = 'kids' | 'dark' | 'light' | 'music' | 'calm' | 'factual';

const FAMILY_OF: Record<string, ExampleFamily> = {
  cartoon: 'kids', anime: 'kids',
  horror: 'dark', thriller: 'dark', mystery: 'dark', action: 'dark',
  romance: 'light', comedy: 'light',
  music_video: 'music',
  meditation: 'calm', ayurveda: 'calm', sanatan: 'calm',
};

export const exampleFamilyOf = (niche: string): ExampleFamily => FAMILY_OF[niche.trim().toLowerCase()] ?? 'factual';

type ExampleKey = 'topic' | 'promise' | 'audience' | 'tone' | 'mustInclude' | 'mustAvoid' | 'preferredSources' | 'narrationLanguage' | 'filmLook' | 'visualStyle';

const EXAMPLES: Record<ExampleFamily, Record<ExampleKey, string>> = {
  kids: {
    topic: 'A little robot gardener learns that a lost firefly needs help finding its way home.',
    promise: 'Viewers learn that a small kind act can light up a whole garden.',
    audience: 'Children 4 to 8 and the grown-ups who watch with them. No prior knowledge needed.',
    tone: 'warm, playful, gentle',
    mustInclude: 'a friendly robot; three glowing fireflies; a happy ending at sunset',
    mustAvoid: 'scary moments; any real brand; violence',
    preferredSources: 'Not needed for an invented story. Leave empty.',
    narrationLanguage: 'English',
    filmLook: 'warm Amber with a little mist, strength 60',
    visualStyle: 'soft 3D cartoon, rounded shapes, warm saturated colours, gentle rim light',
  },
  dark: {
    topic: 'A night watchman at an empty station hears a train that is not on any timetable.',
    promise: 'Viewers feel the dread of a place that should be empty, and a twist they did not expect.',
    audience: 'Adults and older teens who enjoy slow-building suspense.',
    tone: 'tense, eerie, restrained',
    mustInclude: 'a single location; a sound that repeats; a final reveal',
    mustAvoid: 'gore; real people; real brands',
    preferredSources: 'Not needed for an invented story. Leave empty.',
    narrationLanguage: 'English',
    filmLook: 'cold Teal with deep shadows, strength 70',
    visualStyle: 'cinematic noir, low light, deep shadows, desaturated colour',
  },
  light: {
    topic: 'Two rival food-truck owners are stuck in the same traffic jam and have to share one working stove.',
    promise: 'Viewers laugh at the rivalry and smile at how it ends.',
    audience: 'Families and young adults who like light, feel-good stories.',
    tone: 'funny, warm, quick',
    mustInclude: 'a running joke; a surprise helper; a warm last scene',
    mustAvoid: 'mean jokes; real brands; swearing',
    preferredSources: 'Not needed for an invented story. Leave empty.',
    narrationLanguage: 'English',
    filmLook: 'bright Golden with soft contrast, strength 50',
    visualStyle: 'bright colourful comedy, clean light, expressive faces',
  },
  music: {
    topic: 'A lone dancer moves through a rain-soaked city at night to the beat of the song.',
    promise: 'Viewers feel the energy of the song and remember its look.',
    audience: 'Fans of the song and of short music films, 16 to 35.',
    tone: 'moody, energetic, stylish',
    mustInclude: 'a repeating visual motif; a chorus moment; neon light',
    mustAvoid: 'real brands; text over the picture',
    preferredSources: 'Not needed. Leave empty.',
    narrationLanguage: 'No narration (music only)',
    filmLook: 'neon Magenta and Cyan, strength 65',
    visualStyle: 'stylised music video, neon light, wet streets, strong contrast',
  },
  calm: {
    topic: 'A ten-minute guided evening wind-down to release the day and prepare for sleep.',
    promise: 'Viewers end the film calmer, with a simple practice they can repeat.',
    audience: 'Adults of any age who want a quiet routine. No experience needed.',
    tone: 'calm, kind, steady',
    mustInclude: 'slow breathing cues; a closing silence; soft natural scenes',
    mustAvoid: 'medical claims; sudden sounds; fast cuts',
    preferredSources: 'Books, texts or teachers you want the film to follow, for example the source of a practice.',
    narrationLanguage: 'English',
    filmLook: 'soft Dusk with a gentle glow, strength 40',
    visualStyle: 'peaceful nature, slow light, soft focus, warm earth tones',
  },
  factual: {
    topic: 'How the Roman aqueducts brought clean water to a city, and why some still stand.',
    promise: 'Viewers understand how the aqueducts worked and can explain why they lasted.',
    audience: 'Curious adults who know little about the subject.',
    tone: 'clear, curious, steady',
    mustInclude: 'one real example you can name; one number a viewer will remember',
    mustAvoid: 'unproven claims; modern brands; graphic scenes',
    preferredSources: 'Museums, universities, encyclopedias or books you trust, for example Britannica or a national museum.',
    narrationLanguage: 'English',
    filmLook: 'natural Documentary grade, strength 40',
    visualStyle: 'documentary realism, natural light, archive-style textures, calm camera',
  },
};

/** Fields that are plain numbers: the same example for every niche. */
const NUMBERS: Record<string, string> = {
  lengthSeconds: '120 for a two-minute film.',
  secondsPerShot: '8',
  titleCardSeconds: '8',
  bannerSeconds: '8',
  endCardSeconds: '10',
  musicVolume: '40 keeps the music under the voice.',
  musicFadeIn: '2',
  musicFadeOut: '3',
};

/** The example for one brief field, or '' when the field has none (a choice box shows its options instead). */
export const briefExample = (key: string, niche: string): string => {
  if (NUMBERS[key]) return NUMBERS[key];
  const family = EXAMPLES[exampleFamilyOf(niche)];
  return (family as Record<string, string>)[key] ?? '';
};

/** The brief keys that show an example. */
export const EXAMPLE_KEYS: string[] = [...Object.keys(NUMBERS), ...Object.keys(EXAMPLES.factual)];
