import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseAuteurScript } from './grammarParser.ts';
import { lintAuteurScript } from './linter.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE } from './types.ts';

const parseAndLint = (text: string) => {
  const parsed = parseAuteurScript(text);
  return lintAuteurScript(parsed, text);
};

// --- camera-slot-reused -------------------------------------------------------------------------

test('camera-slot-reused: flags the same CAM slot used in two non-adjacent macro-states', () => {
  const text = '[EXECUTION]\nS1 [CAM 01] a\nS2 no camera here\nS3 [CAM 01] b';
  const issues = parseAndLint(text);
  assert.equal(issues.some((i) => i.ruleId === 'camera-slot-reused'), true);
});

test('camera-slot-reused: does not flag the same CAM slot in two adjacent macro-states', () => {
  const text = '[EXECUTION]\nS1 [CAM 01] a\nS2 [CAM 01] b';
  const issues = parseAndLint(text);
  assert.equal(issues.some((i) => i.ruleId === 'camera-slot-reused'), false);
});

test('camera-slot-reused: does not flag two different CAM slots', () => {
  const text = '[EXECUTION]\nS1 [CAM 01] a\nS2 filler\nS3 [CAM 02] b';
  const issues = parseAndLint(text);
  assert.equal(issues.some((i) => i.ruleId === 'camera-slot-reused'), false);
});

// --- macro-state-has-no-content -----------------------------------------------------------------

test('macro-state-has-no-content: flags a macro-state whose lines are all blank', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nS1 real content');
  // Hand-build a parsed script with an empty macro-state to exercise the rule directly, since the
  // parser itself never creates a state from a blank line.
  const withBlankState = {
    ...parsed,
    executionStates: [
      ...parsed.executionStates,
      { index: 2, firstLine: { rawLine: '   ', tags: [], lineNumber: 5 }, subStates: [{ rawLine: '', tags: [], lineNumber: 6 }], startIndex: 0, endIndex: 0 },
    ],
  };
  const issues = lintAuteurScript(withBlankState, '[EXECUTION]\nS1 real content');
  assert.equal(issues.some((i) => i.ruleId === 'macro-state-has-no-content'), true);
});

test('macro-state-has-no-content: does not flag a macro-state with real content', () => {
  const issues = parseAndLint('[EXECUTION]\nS1 real content here');
  assert.equal(issues.some((i) => i.ruleId === 'macro-state-has-no-content'), false);
});

test('macro-state-has-no-content: a state with blank first line but a non-blank sub-state is not flagged', () => {
  const parsed = parseAuteurScript('[EXECUTION]\nFirst line here.\n-> a real beat');
  const issues = lintAuteurScript(parsed, '[EXECUTION]\nFirst line here.\n-> a real beat');
  assert.equal(issues.some((i) => i.ruleId === 'macro-state-has-no-content'), false);
});

// --- dialogue-without-speaker-consistency --------------------------------------------------------

test('dialogue-without-speaker-consistency: warns when a speaker is never mentioned in INTENT/PROP', () => {
  const text = '[INTENT]\nA quiet story.\n[EXECUTION]\nGina says (calm) {Hello there.}';
  const issues = parseAndLint(text);
  assert.equal(issues.some((i) => i.ruleId === 'dialogue-without-speaker-consistency'), true);
});

test('dialogue-without-speaker-consistency: no warning when the speaker is mentioned in INTENT', () => {
  const text = '[INTENT]\nGina discovers a secret.\n[EXECUTION]\nGina says (calm) {Hello there.}';
  const issues = parseAndLint(text);
  assert.equal(issues.some((i) => i.ruleId === 'dialogue-without-speaker-consistency'), false);
});

test('dialogue-without-speaker-consistency: no warning when the speaker is mentioned in PROP', () => {
  const text = '[PROP]\nGina\'s locket.\n[EXECUTION]\nGina says (calm) {Hello there.}';
  const issues = parseAndLint(text);
  assert.equal(issues.some((i) => i.ruleId === 'dialogue-without-speaker-consistency'), false);
});

// --- empty-required-block-missing -----------------------------------------------------------------

test('empty-required-block-missing: errors when INTENT is missing', () => {
  const issues = parseAndLint('[EXECUTION]\nS1 line.');
  assert.equal(issues.some((i) => i.ruleId === 'empty-required-block-missing' && /INTENT/.test(i.message)), true);
});

test('empty-required-block-missing: errors when EXECUTION is missing', () => {
  const issues = parseAndLint('[INTENT]\nSome intent.');
  assert.equal(issues.some((i) => i.ruleId === 'empty-required-block-missing' && /EXECUTION/.test(i.message)), true);
});

test('empty-required-block-missing: no error when both INTENT and EXECUTION are present', () => {
  const issues = parseAndLint('[INTENT]\nSome intent.\n[EXECUTION]\nS1 line.');
  assert.equal(issues.some((i) => i.ruleId === 'empty-required-block-missing'), false);
});

// --- unclosed-bracket-tag ----------------------------------------------------------------------

test('unclosed-bracket-tag: warns on an unmatched "["', () => {
  const issues = parseAndLint('[INTENT]\nThis line has [CAM 01 with no closing bracket.');
  assert.equal(issues.some((i) => i.ruleId === 'unclosed-bracket-tag'), true);
});

test('unclosed-bracket-tag: warns on an unmatched "]"', () => {
  const issues = parseAndLint('[INTENT]\nThis line has CAM 01] with no opening bracket.');
  assert.equal(issues.some((i) => i.ruleId === 'unclosed-bracket-tag'), true);
});

test('unclosed-bracket-tag: no warning when brackets are balanced', () => {
  const issues = parseAndLint('[INTENT]\n[CAM 01] is balanced.');
  assert.equal(issues.some((i) => i.ruleId === 'unclosed-bracket-tag'), false);
});

// --- shipped example ------------------------------------------------------------------------------

test('the shipped example script produces zero lint ERRORS (warnings are acceptable)', () => {
  const parsed = parseAuteurScript(EMPTY_AUTEUR_SCRIPT_STATE.scriptText);
  const issues = lintAuteurScript(parsed, EMPTY_AUTEUR_SCRIPT_STATE.scriptText);
  const errorIssues = issues.filter((i) => i.severity === 'error');
  assert.deepEqual(errorIssues, []);
});

// --- defensive behavior ----------------------------------------------------------------------------

test('lintAuteurScript does not throw on a malformed parsed-script shape', () => {
  // @ts-expect-error intentionally passing a bad shape to prove the function is defensive
  assert.doesNotThrow(() => lintAuteurScript(null, 'anything'));
});

test('lintAuteurScript does not throw when scriptText is not a string', () => {
  const parsed = parseAuteurScript('[INTENT]\nhi\n[EXECUTION]\nS1 line.');
  // @ts-expect-error intentionally passing a bad type to prove the function is defensive
  assert.doesNotThrow(() => lintAuteurScript(parsed, undefined));
});

test('a completely empty script produces the two missing-required-block errors and nothing throws', () => {
  assert.doesNotThrow(() => parseAndLint(''));
  const issues = parseAndLint('');
  assert.equal(issues.filter((i) => i.ruleId === 'empty-required-block-missing').length, 2);
});

test('every issue carries a ruleId, ruleName, severity, line and message', () => {
  const issues = parseAndLint('[EXECUTION]\nS1 line.');
  issues.forEach((issue) => {
    assert.equal(typeof issue.ruleId, 'string');
    assert.equal(typeof issue.ruleName, 'string');
    assert.equal(['warn', 'error'].includes(issue.severity), true);
    assert.equal(typeof issue.line, 'number');
    assert.equal(typeof issue.message, 'string');
  });
});
