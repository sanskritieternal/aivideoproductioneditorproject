// The rules of one film (GEN-063): turned off, added, none, and that the run's niche (and so every prompt) follows them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { approveBrief, createRun, reopenBrief, setRunRules, withBrief } from './brief.ts';
import { buildResearchPrompt } from './research.ts';
import { applyRunRules, DEFAULT_RUN_RULES, nicheFromRules, rulesOf, rulesSummary } from './runRules.ts';
import { lib, niche as baseNiche } from './testRun.ts';
import { NICHE_SECTIONS, type Niche, type RunRules } from './types.ts';

const niche: Niche = { ...baseNiche, id: 'Sanatan', name: 'Sanatan', defaultStructureId: 'Story_Arc', sections: {
  useWhen: ['A story from the tradition.'], must: ['Name the source of every verse.', 'Keep the tone respectful.'], never: ['Never mock a deity.'], research: ['Use primary texts first.'],
  bible: ['Describe each deity once.'], scriptAndShots: ['Default structure: `Story_Arc`.', 'Open on the question.'], disclaimers: ['Close with the tradition disclaimer.'],
  stopAndAsk: ['A claim that is disputed.'], checklist: ['Every verse has a source.'] } };
const library = { ...lib, niches: [niche] };
const choose = (patch: Partial<RunRules>): RunRules => ({ ...DEFAULT_RUN_RULES, mode: 'choose', ...patch });

test('the niche mode and a run with no rules choice keep the niche as it is', () => {
  assert.equal(applyRunRules(niche, undefined), niche);
  assert.equal(applyRunRules(niche, DEFAULT_RUN_RULES), niche);
  assert.deepEqual(rulesOf({}), DEFAULT_RUN_RULES);
});

test('choose: a rule that is off is gone, a rule that is added is there, the others stay, the Library niche is not changed', () => {
  const rules = choose({ off: { must: ['Keep the tone respectful.'], checklist: ['Every verse has a source.'] }, added: { must: ['Keep it under two minutes.'], never: ['No music over the verse.'] } });
  const applied = applyRunRules(niche, rules)!;
  assert.deepEqual(applied.sections.must, ['Name the source of every verse.', 'Keep it under two minutes.']);
  assert.deepEqual(applied.sections.never, ['Never mock a deity.', 'No music over the verse.']);
  assert.deepEqual(applied.sections.checklist, []);
  assert.deepEqual(applied.sections.research, niche.sections.research);
  assert.deepEqual(niche.sections.must, ['Name the source of every verse.', 'Keep the tone respectful.'], 'the Library niche is untouched');
  assert.deepEqual(rulesSummary(rules), { off: 2, added: 2 });
});

test('the default structure line and the use-when line cannot be turned off', () => {
  const applied = applyRunRules(niche, choose({ off: { scriptAndShots: ['Default structure: `Story_Arc`.', 'Open on the question.'], useWhen: ['A story from the tradition.'] } }))!;
  assert.deepEqual(applied.sections.scriptAndShots, ['Default structure: `Story_Arc`.']);
  assert.deepEqual(applied.sections.useWhen, ['A story from the tradition.']);
});

test('none: every rule is gone except what the niche is for and its default structure; with no niche there is nothing', () => {
  const applied = applyRunRules(niche, { ...DEFAULT_RUN_RULES, mode: 'none' })!;
  for (const info of NICHE_SECTIONS) if (info.key !== 'useWhen' && info.key !== 'scriptAndShots') assert.deepEqual(applied.sections[info.key], [], info.key);
  assert.deepEqual(applied.sections.scriptAndShots, ['Default structure: `Story_Arc`.']);
  assert.equal(applyRunRules(null, { ...DEFAULT_RUN_RULES, mode: 'none' }), null);
});

test('with no niche in the Library, rules added for the film make a small niche of their own, and none added make none', () => {
  const made = applyRunRules(null, choose({ added: { must: ['Keep it kind.'] } }))!;
  assert.equal(made.id, 'General');
  assert.deepEqual(made.sections.must, ['Keep it kind.']);
  assert.equal(applyRunRules(null, choose({})), null);
});

test('the run takes the adjusted niche while the brief is open, keeps it once approved, and takes the new rules after the brief is reopened', () => {
  let run = createRun('Why kites fly', 'Sanatan', 'step-by-step', library);
  assert.deepEqual(run.snapshots.niche!.sections.must, niche.sections.must);
  run = setRunRules(run, choose({ off: { must: ['Keep the tone respectful.'] }, added: { research: ['Prefer a printed edition.'] } }), library);
  assert.deepEqual(run.snapshots.niche!.sections.must, ['Name the source of every verse.']);
  assert.deepEqual(run.snapshots.niche!.sections.research, ['Use primary texts first.', 'Prefer a printed edition.']);
  run = withBrief(run, { brief: { ...run.brief, tone: 'calm' } }, library);
  assert.deepEqual(run.snapshots.niche!.sections.research, ['Use primary texts first.', 'Prefer a printed edition.'], 'a brief edit keeps the rules choice');
  run = approveBrief(run, library);
  const frozen = setRunRules(run, choose({ added: { must: ['Late rule.'] } }), library);
  assert.deepEqual(frozen.snapshots.niche!.sections.must, ['Name the source of every verse.'], 'an approved brief keeps its snapshots');
  assert.equal(frozen.rules!.added.must![0], 'Late rule.');
  const reopened = reopenBrief(frozen, library);
  assert.deepEqual(reopened.snapshots.niche!.sections.must, ['Name the source of every verse.', 'Keep the tone respectful.', 'Late rule.'], 'reopening takes the rules the film now has (this choice turned nothing off)');
});

test('a prompt for a step carries the added rule and not the rule that is off', () => {
  let run = createRun('Why kites fly', 'Sanatan', 'step-by-step', library);
  run = setRunRules(run, choose({ off: { research: ['Use primary texts first.'] }, added: { research: ['Prefer a printed edition.'] } }), library);
  const prompt = buildResearchPrompt(run.brief, run.snapshots.niche);
  assert.ok(prompt.includes('Prefer a printed edition.'));
  assert.ok(!prompt.includes('Use primary texts first.'));
});

test('a niche made from a film\'s rules has its own id and name and the adjusted rules', () => {
  const applied = applyRunRules(niche, choose({ added: { must: ['Keep it under two minutes.'] } }))!;
  const saved = nicheFromRules(applied, 'Sanatan_short', 'Sanatan short', '2026-12-20T00:00:00.000Z');
  assert.equal(saved.id, 'Sanatan_short');
  assert.equal(saved.name, 'Sanatan short');
  assert.equal(saved.origin, 'user');
  assert.deepEqual(saved.sections.must, ['Name the source of every verse.', 'Keep the tone respectful.', 'Keep it under two minutes.']);
});
