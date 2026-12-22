/** Genre cards for Indian viewers of short vertical drama. Written for this app. */
export type GenreCard = {
  id: string;
  name: string;
  about: string;
  expect: string[];
  hooks: string[];
  wornOut: string[];
};

export const GENRE_CARDS: GenreCard[] = [
  {
    id: 'revenge',
    name: 'Revenge',
    about: 'Someone was cheated, blamed or thrown out, and comes back with a plan.',
    expect: ['The wrong is shown early and is easy to understand', 'Each episode costs the guilty side something real', 'The hero has a line they will not cross', 'Family or neighbours who once kept quiet must choose a side'],
    hooks: ['The hero walks into the wedding, court or board meeting where nobody expected them', 'A signed paper turns up with the wrong name on it', 'The person who caused the fall asks the hero for help without knowing who they are'],
    wornOut: ['A slap repeated from three angles', 'A villain who explains the whole plan aloud', 'The hero becomes rich overnight with no reason given'],
  },
  {
    id: 'hidden-identity',
    name: 'Hidden identity',
    about: 'One person lives under a false name, job or family, and the truth comes closer every day.',
    expect: ['Viewers know the secret before the other characters do', 'Small details nearly give it away: a ring, an accent, an old photo', 'A good reason for hiding', 'The reveal changes who has power in the room'],
    hooks: ['The new cook knows the code to the family safe', 'A stranger calls the hero by a name they left behind', 'The owner is treated badly in their own shop'],
    wornOut: ['Spectacles as the only disguise', 'A reveal by a phone call heard through a door', 'Everyone kneels at the end of the scene'],
  },
  {
    id: 'family-secrets',
    name: 'Family secrets',
    about: 'A joint family keeps something quiet: a child, a debt, a will, a marriage.',
    expect: ['Elders with their own reasons, not only strictness', 'Kitchen, courtyard and festival scenes where a lot is said by silence', 'Love and duty pull in different directions', 'The secret hurts someone who did nothing wrong'],
    hooks: ['A name is missing when the property papers are read aloud', 'Grandmother sets one plate too many every evening', 'A courier brings a gift from someone the family says is dead'],
    wornOut: ['Endless kitchen plotting with no result', 'Lost memory that comes back when needed', 'A mother-in-law who is cruel for no reason'],
  },
  {
    id: 'second-chance',
    name: 'Second-chance romance',
    about: 'Two people who parted meet again when life has changed both of them.',
    expect: ['A clear reason why they parted, and it was not only a misunderstanding', 'Old habits that show they still know each other', 'A present problem they must solve together', 'Tenderness in small acts, not only in speeches'],
    hooks: ['They are booked into the same train compartment for eighteen hours', 'The doctor on duty is the one who left', 'Their child brings both of them to the same school meeting'],
    wornOut: ['Rain that starts exactly when they meet', 'A jealous rival with no life of their own', 'A misunderstanding that one sentence would solve'],
  },
  {
    id: 'rebirth',
    name: 'Rebirth',
    about: 'Someone wakes up in an earlier year or in another life, and remembers how it all went wrong.',
    expect: ['One clear rule for how it works, kept to the end', 'The hero uses what they know, and it does not always work', 'People they lost are alive again', 'Changing one thing breaks another'],
    hooks: ['They wake on the morning of the wedding that ruined them', 'They answer a question before it is asked', 'The date on the newspaper is ten years old, and tonight there is a fire'],
    wornOut: ['Winning the lottery as the first act', 'Explaining the rule in a long voice-over', 'A hero who knows everything and is never surprised'],
  },
  {
    id: 'workplace-comedy',
    name: 'Workplace comedy',
    about: 'An office, shop, clinic or call centre where small troubles grow large.',
    expect: ['Characters who want simple things very badly', 'Jokes that come from who they are', 'One problem for each episode, solved in a way that starts the next', 'Language as people really mix it at work'],
    hooks: ['The whole office gets a mail meant for one person', 'The new trainee is the old teacher of the boss', 'The air conditioner breaks on the day the investor comes'],
    wornOut: ['Accent jokes', 'A boss who only shouts', 'A laugh sound under every line'],
  },
];

export const genreCard = (id: string): GenreCard | undefined => GENRE_CARDS.find((card) => card.id === id);
/** The card as lines for the text model. */
export const genreNotes = (id: string): string => {
  const card = genreCard(id);
  if (!card) return '';
  return `Genre: ${card.name}. ${card.about}\nViewers expect: ${card.expect.join('; ')}.\nAvoid these worn-out plots: ${card.wornOut.join('; ')}.`;
};
