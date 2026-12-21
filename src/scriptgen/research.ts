// Step 2 of a run, the research: sources and the facts that rest on them, written as 2_Research.md, the checks the screen shows, the
// prompt for the model and the strict reading of its answer. Plain functions only (they run under node's test runner).

import { plannedShots, type Brief } from './brief.ts';
import type { Niche, Research, ResearchFact, ResearchShowItem, ResearchSource, ResearchTerm, Run } from './types.ts';
import type { ResearchHit } from '../types.ts';

export const SOURCE_TYPES = ['primary', 'reference', 'journalism', 'official', 'original'];
export const CONFIDENCE_LEVELS = ['high', 'medium', 'canon'];
export const SHOW_KINDS: ResearchShowItem['kind'][] = ['character', 'environment', 'prop'];

export const emptyResearch = (): Research => ({ question: '', sources: [], facts: [], disputed: [], doNotClaim: [], terms: [], show: [], openItems: [] });

/** The source that stands for a story's own invented facts. */
export const CANON_SOURCE: ResearchSource = { id: 'S0', url: '', title: 'Invented for this story', type: 'original', why: '—', tags: 'canon', checked: true };

const numberOf = (id: string): number => parseInt(id.replace(/\D/g, ''), 10) || 0;

/** The next free id with the prefix: S1, S2 ... (S0 is the canon source) or F1, F2 ... or C1, C2 ... */
export const nextId = (prefix: 'S' | 'F' | 'C', ids: string[]): string => `${prefix}${Math.max(0, ...ids.filter((id) => id.startsWith(prefix)).map(numberOf)) + 1}`;

const cell = (text: string): string => text.replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ').trim();
const bullets = (items: string[], none: string): string => (items.filter((item) => item.trim()).length ? items.filter((item) => item.trim()).map((item) => `- ${cell(item)}`).join('\n') : `- ${none}`);

/** The text of 2_Research.md, in the tables the checker and the later steps read. */
export const researchToText = (research: Research, title: string): string => {
  const usesCanon = research.facts.some((fact) => fact.sources.includes('S0'));
  const sources = research.sources.some((source) => source.id === 'S0') || !usesCanon ? research.sources : [CANON_SOURCE, ...research.sources];
  // An empty cell is written as in the generator's own files: `| |`, not `|  |`.
  const line = (row: string[]): string => {
    let out = `| ${row.join(' | ')} |`;
    while (/\|\s{2,}\|/.test(out)) out = out.replace(/\|\s{2,}\|/g, '| |');
    return out;
  };
  const rows = (items: string[][]): string => items.map(line).join('\n');
  return [
    `# Research — ${cell(title) || 'Untitled'}`,
    '',
    '## Question',
    research.question.trim() || '(not written yet)',
    '',
    '## Sources',
    '',
    '| id | url | title | type | why it is trusted | tags |',
    '|---|---|---|---|---|---|',
    rows(sources.map((s) => [s.id, cell(s.url), cell(s.title), cell(s.type), cell(hasAcceptedCitation(s) ? `${CITED_MARKER} ${citationText(s)}. ${s.why}`.trim() : s.why), cell(s.tags)])),
    '',
    '## Verified facts',
    '',
    '| id | fact | sources | confidence | notes |',
    '|---|---|---|---|---|',
    rows(research.facts.map((f) => [f.id, cell(f.fact), f.sources.join(', '), cell(f.confidence), cell(f.notes)])),
    '',
    '## Disputed or uncertain',
    bullets(research.disputed, 'None.'),
    '',
    '## Do not claim',
    bullets(research.doNotClaim, 'Nothing beyond the facts above.'),
    '',
    '## Names, terms and pronunciation',
    '',
    '| term | meaning | pronunciation or spelling note | source |',
    '|---|---|---|---|',
    rows(research.terms.map((t) => [cell(t.term), cell(t.meaning), cell(t.note), cell(t.source)])),
    '',
    '## People, places and things to show',
    '',
    '| what | kind (character / environment / prop) | why it matters | facts it rests on |',
    '|---|---|---|---|',
    rows(research.show.map((s) => [cell(s.what), s.kind, cell(s.why), s.facts.join(', ')])),
    '',
    '## Open items for the user',
    bullets(research.openItems, 'None.'),
    '',
  ].filter((line, index, all) => !(line === '' && all[index - 1] === '' )).join('\n').replace(/\|\n\n\n/g, '|\n\n');
};

/** "2nd edition, 2009, p. 41": how an offline source is named in a line. */
export const citationText = (source: Pick<ResearchSource, 'citation'>): string => {
  const edition = source.citation?.edition.trim() ?? '';
  const page = source.citation?.page.trim() ?? '';
  return [edition, page ? (/^(pp?\.|pages?)/i.test(page) ? page : `p. ${page}`) : ''].filter(Boolean).join(', ');
};

/** The accepted-citation state (C-016): no link, and both the edition and the page written. Such a source needs no opening and no tick. */
export const hasAcceptedCitation = (source: Pick<ResearchSource, 'url' | 'citation'>): boolean => !source.url.trim() && Boolean(source.citation?.edition.trim() && source.citation?.page.trim());

/** What a source is, for the screen: opened (link ticked), unchecked (link not ticked), cited (accepted by edition and page) or no-link. */
export const sourceState = (source: ResearchSource): 'checked' | 'unchecked' | 'cited' | 'no-link' =>
  source.url.trim() ? (source.checked ? 'checked' : 'unchecked') : hasAcceptedCitation(source) ? 'cited' : 'no-link';

/** How many sources are accepted by citation instead of a link. */
export const acceptedCitationCount = (research: Research): number => research.sources.filter(hasAcceptedCitation).length;

/** The marker the written source row carries for an accepted citation; the checker reads it so it does not ask for a link. */
export const CITED_MARKER = 'Offline source, cited:';

const validUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) && parsed.hostname.includes('.') && !/(^|\.)example\.(com|org|net)$/i.test(parsed.hostname) && !/\s/.test(url);
  } catch { return false; }
};
export const isRealLookingUrl = validUrl;

export type ResearchIssue = { level: 'error' | 'warning'; text: string };

/** What the screen tells you about the research. Errors stop the approval (an unopened source among them); warnings do not. */
export const researchIssues = (research: Research, brief: Brief, mode: ResearchMode = 'full'): ResearchIssue[] => {
  const issues: ResearchIssue[] = [];
  const err = (text: string) => issues.push({ level: 'error', text });
  const warn = (text: string) => issues.push({ level: 'warning', text });
  if (!research.question.trim()) err('Write the research question.');
  const ids = new Set(research.sources.map((source) => source.id));
  ids.add('S0');
  const used = new Map<string, string[]>();
  for (const fact of research.facts) for (const id of fact.sources) used.set(id, [...(used.get(id) || []), fact.id]);
  const seen = new Set<string>();
  for (const source of research.sources) {
    if (seen.has(source.id)) err(`Two sources are called ${source.id}.`);
    seen.add(source.id);
    if (!source.title.trim()) err(`${source.id} has no title.`);
    if (source.url.trim() && !validUrl(source.url.trim())) err(`${source.id}: "${source.url.trim().slice(0, 50)}" is not a real web address (it must start with http:// or https:// and name a site).`);
    if (!source.url.trim() && source.id !== 'S0') {
      if (hasAcceptedCitation(source)) { if (!used.has(source.id)) warn(`${source.id} is cited from ${citationText(source)} but is not used by any fact.`); }
      else if (source.citation && (source.citation.edition.trim() || source.citation.page.trim())) warn(`${source.id} is a book or manuscript source: write both the edition and the page to accept it without a link.`);
      else warn(`${source.id} has no link. Find one, or remove the source (the bible only accepts sources with a link).`);
    }
    if (source.url.trim() && !source.checked) {
      if (used.has(source.id)) {
        if (mode === 'light') warn(`${source.id} is not opened. Light research keeps it and lists it as unchecked; open it and tick it when you can.`);
        else err(`Open ${source.id} and tick "I opened it": ${(used.get(source.id) || []).join(', ')} rest${used.get(source.id)!.length === 1 ? 's' : ''} on it.`);
      }
      else warn(`${source.id} is not used by any fact and is not checked. Remove it or use it.`);
    }
    if (source.url.trim() && source.checked && !used.has(source.id)) warn(`${source.id} is not used by any fact.`);
  }
  const factIds = new Set<string>();
  for (const fact of research.facts) {
    if (factIds.has(fact.id)) err(`Two facts are called ${fact.id}.`);
    factIds.add(fact.id);
    if (!fact.fact.trim()) err(`${fact.id} has no text.`);
    if (!fact.sources.length) err(`${fact.id} cites no source.`);
    for (const id of fact.sources) if (!ids.has(id)) err(`${fact.id} cites ${id}, which is not in the sources.`);
    const cited = research.sources.filter((source) => fact.sources.includes(source.id));
    if (fact.confidence === 'high' && fact.sources.length < 2 && !cited.some((source) => source.type === 'primary')) warn(`${fact.id} is rated high but rests on one source that is not primary; "medium" is the honest rating.`);
  }
  if (!research.facts.some((fact) => /^F\d+$/.test(fact.id))) err('There is no verified fact yet. Add at least one real fact (F1, F2 ...); the story\'s own canon (C1 ...) does not count.');
  const shots = plannedShots(brief);
  const real = research.facts.filter((fact) => fact.confidence !== 'canon').length;
  if (shots && real < Math.floor(shots / 4)) warn(`${real} facts for about ${shots} shots. One fact for every two shots is the guide; the script may run short of things to say.`);
  if (!research.doNotClaim.some((line) => line.trim())) warn('Write at least one thing the script must not claim.');
  // A disputed point is worth only as much as the source of each view (APP-250): name the source (S2) or give its link in the line.
  research.disputed.map((line) => line.trim()).filter(Boolean).forEach((line, index) => {
    const named = [...new Set(line.match(/\bS\d+\b/g) ?? [])];
    const hasLink = /https?:\/\/\S+/i.test(line);
    const label = `Disputed point ${index + 1} ("${line.slice(0, 40)}${line.length > 40 ? '...' : ''}")`;
    if (!named.length && !hasLink) warn(`${label} does not name a source. Write the source id, such as S2, with each view.`);
    for (const id of named) if (!ids.has(id)) warn(`${label} names ${id}, which is not in the sources.`);
  });
  return issues;
};

// ---- asking the model ----------------------------------------------------------------------------------------------------

export const targetFactCount = (brief: Brief): number => Math.min(40, Math.max(4, Math.round(plannedShots(brief) / 2) || 6));

const bulletList = (title: string, items: string[]): string => (items.length ? `${title}:\n${items.map((item) => `- ${item}`).join('\n')}\n` : '');

/** The most the notes of the Research page add to the prompt, so a long report cannot crowd out the brief. */
export const NOTES_PROMPT_MAX = 4000;

/** The notes brought from the project's Research page as lines of the prompt: leads to look for, not facts. */
export const notesPromptLines = (notes: string[] | undefined): string[] => {
  const given = (notes ?? []).map((note) => note.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!given.length) return [];
  const lines: string[] = [];
  let used = 0;
  let left = 0;
  for (const note of given) {
    if (used + note.length > NOTES_PROMPT_MAX && lines.length) { left += 1; continue; }
    const kept = note.length > NOTES_PROMPT_MAX ? `${note.slice(0, NOTES_PROMPT_MAX - 1).trimEnd()}…` : note;
    lines.push(`- ${kept}`);
    used += kept.length;
  }
  return [
    "Notes the owner brought from the project's Research page. They are leads only: not verified, with no source numbers, and a link in them may be wrong. Use them to decide what to look for. Every fact still needs one of YOUR sources:",
    ...lines,
    ...(left ? [`- (${left} more note${left === 1 ? '' : 's'} left out to keep this short)`] : []),
  ];
};

export const buildResearchPrompt = (brief: Brief, niche: Pick<Niche, 'name' | 'sections'> | null, notes?: string[]): string => {
  const facts = targetFactCount(brief);
  return [
    'You are researching a video before its script is written. Everything the script will state as fact must come from this research.',
    'Return only the JSON asked for. Never invent or guess a web address: give a link only when you are sure the page exists, otherwise leave the link empty.',
    'The user will open every link and check it, so a made-up source costs them time. Prefer a few sound sources to many doubtful ones.',
    '',
    `Topic: ${brief.topic}`,
    brief.promise ? `Promise to the viewer: ${brief.promise}` : '',
    brief.audience ? `Audience: ${brief.audience}` : '',
    `Narration language: ${brief.narrationLanguage || 'English'}`,
    brief.mustInclude ? `Must include: ${brief.mustInclude}` : '',
    brief.mustAvoid ? `Must avoid: ${brief.mustAvoid}` : '',
    brief.preferredSources ? `Preferred sources: ${brief.preferredSources}` : '',
    niche ? `Niche: ${niche.name}.` : 'Niche: General.',
    niche ? bulletList('Research rules for this niche (follow them, including the order of sources)', niche.sections.research) : '',
    niche ? bulletList('The content must', niche.sections.must) : '',
    niche ? bulletList('The content never', niche.sections.never) : '',
    ...notesPromptLines(notes),
    '',
    'Write:',
    '- question: one or two sentences, the research question made from the topic and the promise.',
    `- sources: the sources you rely on. type is one of ${SOURCE_TYPES.join(', ')}. why: one line on why it is trusted. tags: a few lowercase words. For a book or manuscript that has no web page, leave the link empty and give its edition (publisher and year) and the page; never invent a link for it.`,
    `- facts: about ${facts} facts, each in your own words (no long quotations), each tied to the sources that support it by their number in your sources list (1 is the first source). confidence: "high" needs two independent sources or one primary source; "medium" is one secondary source. Weaker facts do not go in.`,
    '- If the film is a made-up story, also give the story\'s own invented facts as facts with canon true and no source numbers; the real things it touches (a craft, an animal, a festival) still need real sources.',
    '- disputed: points where traditions or experts disagree, one line each, with each view and the id of its source (S1, S2 ...). doNotClaim: statements the script must avoid, and why.',
    '- terms: names, terms and pronunciations that will need spelling out (sourceNumber 0 when from no source). show: the people, places and things worth showing, each with kind character, environment or prop, why it matters, and the numbers of the facts it rests on (1 is the first fact). List a person ONCE with a short plain name, even when the film shows them in different clothes or at different ages: costume changes and ages are written later as outfits and age variants of that one character, so do not make one item per look.',
    '- openItems: anything you could not confirm, or a source the user must supply.',
  ].filter((line) => line !== '').join('\n');
};

export const researchJsonSchema = (): Record<string, unknown> => ({
  type: 'OBJECT',
  properties: {
    question: { type: 'STRING' },
    sources: { type: 'ARRAY', items: { type: 'OBJECT', properties: { url: { type: 'STRING' }, title: { type: 'STRING' }, type: { type: 'STRING' }, why: { type: 'STRING' }, tags: { type: 'STRING' }, edition: { type: 'STRING' }, page: { type: 'STRING' } }, required: ['url', 'title', 'type', 'why'] } },
    facts: { type: 'ARRAY', items: { type: 'OBJECT', properties: { fact: { type: 'STRING' }, sourceNumbers: { type: 'ARRAY', items: { type: 'NUMBER' } }, confidence: { type: 'STRING' }, notes: { type: 'STRING' }, canon: { type: 'BOOLEAN' } }, required: ['fact', 'sourceNumbers', 'confidence', 'canon'] } },
    disputed: { type: 'ARRAY', items: { type: 'STRING' } },
    doNotClaim: { type: 'ARRAY', items: { type: 'STRING' } },
    terms: { type: 'ARRAY', items: { type: 'OBJECT', properties: { term: { type: 'STRING' }, meaning: { type: 'STRING' }, note: { type: 'STRING' }, sourceNumber: { type: 'NUMBER' } }, required: ['term', 'meaning'] } },
    show: { type: 'ARRAY', items: { type: 'OBJECT', properties: { what: { type: 'STRING' }, kind: { type: 'STRING' }, why: { type: 'STRING' }, factNumbers: { type: 'ARRAY', items: { type: 'NUMBER' } } }, required: ['what', 'kind', 'why'] } },
    openItems: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['question', 'sources', 'facts'],
});

const text = (value: unknown, max = 500): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').trim().slice(0, max) : '');
const list = (value: unknown, max = 600, limit = 30): string[] => (Array.isArray(value) ? value.map((item) => text(item, max)).filter(Boolean).slice(0, limit) : []);
const numbers = (value: unknown): number[] => (Array.isArray(value) ? value.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n)) : []);

export type ResearchMerge = { research: Research; ignored: string[] };

/**
 * Reads the model's answer. The app gives out the ids itself (S1 ... for sources, F1 ... for facts, C1 ... for the story's own canon),
 * every source with a link starts unchecked, a link that does not look real is dropped, and a fact with no valid source is left out.
 */
export const mergeAiResearch = (answer: unknown): ResearchMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  const ignored: string[] = [];
  const research = emptyResearch();
  research.question = text(data.question, 400);

  const rawSources = Array.isArray(data.sources) ? (data.sources as Array<Record<string, unknown>>).slice(0, 25) : [];
  const idOfNumber = new Map<number, string>();
  rawSources.forEach((raw, index) => {
    const title = text(raw?.title, 200);
    if (!title) { ignored.push(`source ${index + 1}: no title`); return; }
    let url = text(raw?.url, 400);
    if (url && !validUrl(url)) { ignored.push(`source ${index + 1} (${title}): "${url.slice(0, 40)}" does not look like a real link, so the link was left empty`); url = ''; }
    const type = SOURCE_TYPES.find((entry) => entry === text(raw?.type, 40).toLowerCase()) ?? 'reference';
    const id = nextId('S', research.sources.map((s) => s.id));
    idOfNumber.set(index + 1, id);
    const edition = text(raw?.edition, 120);
    const page = text(raw?.page, 40);
    // A book or manuscript with no link, cited by edition and page, is accepted as it stands (C-016); the person can still read and change it.
    research.sources.push({ id, url, title, type, why: text(raw?.why, 300), tags: normalizeTags(text(raw?.tags, 100)), checked: false, ...(!url && edition && page ? { citation: { edition, page } } : {}) });
  });

  const rawFacts = Array.isArray(data.facts) ? (data.facts as Array<Record<string, unknown>>).slice(0, 60) : [];
  const idOfFactNumber = new Map<number, string>();
  rawFacts.forEach((raw, index) => {
    const factText = text(raw?.fact, 600);
    if (!factText) return;
    if (raw?.canon === true) {
      const id = nextId('C', research.facts.map((f) => f.id));
      idOfFactNumber.set(index + 1, id);
      research.facts.push({ id, fact: factText, sources: ['S0'], confidence: 'canon', notes: text(raw?.notes, 200) || 'Invented.' });
      return;
    }
    const sources = [...new Set(numbers(raw?.sourceNumbers).map((n) => idOfNumber.get(n)).filter((id): id is string => Boolean(id)))];
    if (!sources.length) { ignored.push(`fact ${index + 1}: no valid source, so it was left out ("${factText.slice(0, 50)}")`); return; }
    const id = nextId('F', research.facts.map((f) => f.id));
    idOfFactNumber.set(index + 1, id);
    const confidence = text(raw?.confidence, 20).toLowerCase() === 'high' ? 'high' : 'medium';
    research.facts.push({ id, fact: factText, sources, confidence, notes: text(raw?.notes, 200) });
  });

  research.disputed = list(data.disputed);
  research.doNotClaim = list(data.doNotClaim);
  research.openItems = list(data.openItems);
  research.terms = (Array.isArray(data.terms) ? (data.terms as Array<Record<string, unknown>>) : []).slice(0, 60).map((raw): ResearchTerm | null => {
    const term = text(raw?.term, 100);
    if (!term) return null;
    const source = idOfNumber.get(Math.round(Number(raw?.sourceNumber))) ?? '';
    return { term, meaning: text(raw?.meaning, 300), note: text(raw?.note, 200), source };
  }).filter((entry): entry is ResearchTerm => entry !== null);
  research.show = (Array.isArray(data.show) ? (data.show as Array<Record<string, unknown>>) : []).slice(0, 60).map((raw): ResearchShowItem | null => {
    const what = text(raw?.what, 120);
    const kind = SHOW_KINDS.find((entry) => entry === text(raw?.kind, 30).toLowerCase());
    if (!what || !kind) { if (what) ignored.push(`show "${what}": kind must be character, environment or prop`); return null; }
    const facts = [...new Set(numbers(raw?.factNumbers).map((n) => idOfFactNumber.get(n)).filter((id): id is string => Boolean(id)))];
    return { what, kind, why: text(raw?.why, 300), facts };
  }).filter((entry): entry is ResearchShowItem => entry !== null);
  return { research, ignored };
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

/** One round trip: ask, read, merge. Throws a readable message when nothing usable came back. */
export const draftResearchWithAi = async (ask: AskStructured, brief: Brief, niche: Pick<Niche, 'name' | 'sections'> | null, notes?: string[]): Promise<ResearchMerge> => {
  if (!brief.topic?.trim()) throw new Error('The brief has no topic.');
  const answer = parseJson(await ask(buildResearchPrompt(brief, niche, notes), researchJsonSchema()));
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the research was not changed. Try again, or choose another text model in Settings.');
  const result = mergeAiResearch(answer);
  if (!result.research.facts.length) throw new Error(`The model's answer had no fact with a usable source, so the research was not changed.${result.ignored.length ? ` Left out: ${result.ignored.slice(0, 4).join('; ')}.` : ''}`);
  return result;
};

// ---- the run ---------------------------------------------------------------------------------------------------------------

/** "Solar calendar, Tamil Nadu" becomes "solar-calendar, tamil-nadu": lowercase, a hyphen where a tag has a space (the checker asks for this). */
export const normalizeTags = (tags: string): string => tags.split(',').map((tag) => tag.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean).join(', ');

/** The host of a link without "www.", or an empty string when it is not a link. */
const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return ''; } };

/** The link written one way, so the same page is not added twice (host in lower case, no #part, no closing slash). */
export const sameLinkKey = (url: string): string => { try { const u = new URL(url.trim()); return `${u.hostname.replace(/^www\./i, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`; } catch { return url.trim().toLowerCase(); } };

/** official for a government or university site, reference for the rest; the person can change it in the table. */
export const sourceTypeOfUrl = (url: string): string => (/(^|\.)(gov|edu|ac)(\.[a-z]{2})?$/.test(hostOf(url)) || /\.(gov|edu)\./.test(hostOf(url)) ? 'official' : 'reference');

/**
 * A web search result as a source of the research (APP-250): a new row with its link and title and the search snippet as the reason it is trusted
 * (to be read and corrected), never ticked as opened. The same page is not added twice.
 */
export const addSourceFromHit = (research: Research, hit: Pick<ResearchHit, 'url' | 'title' | 'snippet' | 'source'>, opened = false): { research: Research; added: boolean } => {
  const url = (hit.url || '').trim();
  if (!isRealLookingUrl(url)) return { research, added: false };
  if (research.sources.some((source) => source.url.trim() && sameLinkKey(source.url) === sameLinkKey(url))) return { research, added: false };
  const id = nextId('S', [...research.sources.map((source) => source.id), ...research.facts.map((fact) => fact.id)]);
  const why = (hit.snippet || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 240) || (hit.source ? `Found by a web search (${hit.source}).` : 'Found by a web search; say why it can be trusted.');
  const source: ResearchSource = { id, url, title: (hit.title || hostOf(url)).replace(/<[^>]+>/g, '').trim().slice(0, 160), type: sourceTypeOfUrl(url), why, tags: '', checked: opened };
  return { research: { ...research, sources: [...research.sources, source] }, added: true };
};

export type HitChoice = { hit: Pick<ResearchHit, 'url' | 'title' | 'snippet' | 'source'>; /** The person opened the link and says it is what the result claims (C-016: attach and tick in one view). */ opened: boolean };

/**
 * Several search results attached at once, each with its own "I opened it" tick (C-016). A result is ticked only when the person ticked it; the app never
 * ticks for them. Returns how many were added and how many were skipped (a page that is already a source, or a link that is not usable).
 */
export const addSourcesFromHits = (research: Research, choices: HitChoice[]): { research: Research; added: number; skipped: number } => {
  let current = research;
  let added = 0;
  let skipped = 0;
  for (const choice of choices) {
    const result = addSourceFromHit(current, choice.hit, choice.opened);
    if (result.added) { current = result.research; added += 1; } else skipped += 1;
  }
  return { research: current, added, skipped };
};

export const researchOf = (run: Run): Research => run.research ?? emptyResearch();

/** A new draft starts the research again, but the notes the owner brought from the Research page stay (they steered the draft). */
export const keepNotes = (next: Research, previous: Research): Research => (previous.notes?.length ? { ...next, notes: previous.notes } : next);

export const withResearch = (run: Run, research: Research, now: string = new Date().toISOString()): Run => ({ ...run, research, updatedAt: now });

/** Approving step 2 needs the brief approved first, and fixes the research. */
export const approveResearch = (run: Run, now: string = new Date().toISOString()): Run => {
  if (!run.approved.includes(1)) throw new Error('Approve the brief first.');
  return { ...run, approved: [...new Set([...run.approved, 2])].sort((a, b) => a - b), step: Math.max(run.step, 2), updatedAt: now };
};

/** Opens the research again; the steps after it need approving again. */
export const reopenResearch = (run: Run, now: string = new Date().toISOString()): Run => ({ ...run, approved: run.approved.filter((step) => step < 2), script: run.script ? { ...run.script, approved: false } : run.script, updatedAt: now });

// ---- research mode (full or none) ------------------------------------------------------------------------------------------

export type ResearchMode = 'full' | 'light' | 'none';

/** Niches of invented stories: the research step is skipped for them unless the film asks for it. */
const INVENTED_NICHES = new Set(['cartoon', 'anime', 'horror', 'thriller', 'romance', 'comedy', 'action', 'mystery', 'music_video']);

export const defaultResearchMode = (niche: string): ResearchMode => (INVENTED_NICHES.has(niche.trim().toLowerCase()) ? 'none' : 'full');

export const RESEARCH_MODE_LABELS: Record<ResearchMode, string> = { full: 'Research the topic', light: 'Light research (links may stay unchecked)', none: 'No research (an invented story)' };

export const SKIPPED_QUESTION = 'No outside research: this is an invented story.';

/** True for the short research the app writes when research is skipped. */
export const isSkippedResearch = (research: Research | null | undefined): boolean => Boolean(research && research.question === SKIPPED_QUESTION);

/** The research mode of a film. A film that already has research keeps it; a new one follows its niche. */
export const researchModeOf = (run: Run): ResearchMode => {
  if (run.researchMode) return run.researchMode;
  if (run.research && (run.research.sources.length || run.research.facts.length)) return isSkippedResearch(run.research) ? 'none' : 'full';
  return defaultResearchMode(run.brief.niche ?? '');
};

/** The research file of a film without research: one source (the story itself) and one fact that says so, so the checker and the bible have what they read. */
export const skippedResearch = (): Research => ({
  question: SKIPPED_QUESTION,
  sources: [CANON_SOURCE],
  facts: [{ id: 'F1', fact: 'This film is an invented story; nothing in it is offered as a fact about the real world.', sources: ['S0'], confidence: 'medium', notes: 'Research skipped for this film.' }],
  disputed: [], doNotClaim: ['Presenting the invented events as real.'], terms: [], show: [], openItems: [],
});

/** Skips step 2: writes the short research file and approves the step. The brief must be approved. */
export const skipResearch = (run: Run, now: string = new Date().toISOString()): Run => approveResearch({ ...run, researchMode: 'none', research: skippedResearch(), updatedAt: now }, now);

/** Turns research on again for a film that skipped it: the short file goes, step 2 opens empty, the steps after it need approving again. */
export const turnResearchOn = (run: Run, now: string = new Date().toISOString()): Run => ({
  ...reopenResearch(run, now), researchMode: 'full', research: isSkippedResearch(run.research) ? null : run.research,
});

/** Runs after the brief is approved: a film whose mode is none goes straight past step 2. */
export const applyResearchMode = (run: Run, now: string = new Date().toISOString()): Run => {
  const mode = researchModeOf(run);
  if (!run.approved.includes(1) || run.approved.includes(2)) return { ...run, researchMode: mode };
  return mode === 'none' ? skipResearch(run, now) : { ...run, researchMode: mode };
};
