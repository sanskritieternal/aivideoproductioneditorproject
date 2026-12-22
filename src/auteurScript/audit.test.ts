import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseAuteurScript } from './grammarParser.ts';
import { auditAuteurScript } from './audit.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE } from './types.ts';

const parseAndAudit = (text: string) => {
  const parsed = parseAuteurScript(text);
  return auditAuteurScript(parsed, text);
};

// --- Lens 1: Spatial Optics ----------------------------------------------------------------------

test('Spatial Optics: flags a macro-state referencing 3+ different camera slots', () => {
  const text = '[EXECUTION]\nS1 [CAM 01] [CAM 02] [CAM 03] quick cuts';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 1), true);
});

test('Spatial Optics: does not flag a macro-state with only 2 camera slots', () => {
  const text = '[EXECUTION]\nS1 [CAM 01] [CAM 02] two cuts';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 1), false);
});

test('Spatial Optics: counts distinct camera slots across a macro-state\'s sub-states too', () => {
  const text = '[EXECUTION]\nS1 [CAM 01] a\n-> [CAM 02] b\n-> [CAM 03] c';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 1), true);
});

// --- Lens 2: Temporal Pacing ----------------------------------------------------------------------

test('Temporal Pacing: flags an EXECUTION block with >12 macro-states and no sub-states', () => {
  const lines = Array.from({ length: 13 }, (_, i) => `S${i + 1} line ${i + 1}`).join('\n');
  const findings = parseAndAudit(`[EXECUTION]\n${lines}`);
  assert.equal(findings.some((f) => f.lensNumber === 2), true);
});

test('Temporal Pacing: does not flag when there are 12 or fewer macro-states', () => {
  const lines = Array.from({ length: 5 }, (_, i) => `S${i + 1} line ${i + 1}`).join('\n');
  const findings = parseAndAudit(`[EXECUTION]\n${lines}`);
  assert.equal(findings.some((f) => f.lensNumber === 2), false);
});

test('Temporal Pacing: does not flag a long block that does have sub-states', () => {
  const lines = Array.from({ length: 13 }, (_, i) => `S${i + 1} line ${i + 1}\n-> a beat`).join('\n');
  const findings = parseAndAudit(`[EXECUTION]\n${lines}`);
  assert.equal(findings.some((f) => f.lensNumber === 2), false);
});

// --- Lens 3: Props ----------------------------------------------------------------------------------

test('Props: flags a foley tag whose text overlaps a word in a PROP block', () => {
  const text = '[PROP]\nA brass lantern sits on the table.\n[EXECUTION]\nS1 <lantern creaks> something happens';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 3), true);
});

test('Props: no finding when there is no PROP block', () => {
  const text = '[EXECUTION]\nS1 <lantern creaks> something happens';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 3), false);
});

test('Props: no finding when the foley text does not overlap any PROP word', () => {
  const text = '[PROP]\nA brass lantern sits on the table.\n[EXECUTION]\nS1 <thunder rolls> something happens';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 3), false);
});

// --- Lens 4: Acoustics & Voice -------------------------------------------------------------------

test('Acoustics & Voice: flags two consecutive dialogue beats from the same speaker', () => {
  // Note: the dialogue pattern is anchored to the start of the line, so the first line of the
  // macro-state must begin directly with "Speaker says ..." (no leading label text).
  const text = '[EXECUTION]\nMara says (calm) {Hi.}\n-> Mara says (calm) {Still me.}';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 4), true);
});

test('Acoustics & Voice: does not flag dialogue from two different speakers in a row', () => {
  const text = '[EXECUTION]\nMara says (calm) {Hi.}\n-> Theo says (calm) {Hi back.}';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 4), false);
});

test('Acoustics & Voice: does not flag when a non-dialogue beat separates the same speaker', () => {
  const text = '[EXECUTION]\nMara says (calm) {Hi.}\n-> She looks around.\n-> Mara says (calm) {Still me.}';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 4), false);
});

// --- Lens 5: Blocks & Grammar -------------------------------------------------------------------

test('Blocks & Grammar: surfaces every parse error as a warn finding', () => {
  const text = '[EXECUTION]\n-> orphan beat with no macro-state above it';
  const findings = parseAndAudit(text);
  const grammarFindings = findings.filter((f) => f.lensNumber === 5 && f.severity === 'warn');
  assert.equal(grammarFindings.length >= 1, true);
});

test('Blocks & Grammar: flags a CUSTOM block with a non-standard name', () => {
  const text = '[WEATHER NOTE]\nIt is raining.\n[INTENT]\nIntent.\n[EXECUTION]\nS1 line.';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 5 && f.severity === 'info' && /WEATHER NOTE/.test(f.message)), true);
});

test('Blocks & Grammar: no CUSTOM-block finding when every block name is standard', () => {
  const text = '[INTENT]\nIntent.\n[EXECUTION]\nS1 line.';
  const findings = parseAndAudit(text);
  assert.equal(findings.some((f) => f.lensNumber === 5 && f.severity === 'info'), false);
});

// --- Shipped example & defensiveness -------------------------------------------------------------

test('the shipped example script produces findings without throwing', () => {
  const parsed = parseAuteurScript(EMPTY_AUTEUR_SCRIPT_STATE.scriptText);
  assert.doesNotThrow(() => auditAuteurScript(parsed, EMPTY_AUTEUR_SCRIPT_STATE.scriptText));
  const findings = auditAuteurScript(parsed, EMPTY_AUTEUR_SCRIPT_STATE.scriptText);
  assert.equal(Array.isArray(findings), true);
});

test('every finding names one of the five lenses correctly', () => {
  const text = '[INTENT]\nIntent.\n[PROP]\nA brass lantern.\n[EXECUTION]\nS1 [CAM 01] [CAM 02] [CAM 03] <lantern creaks> Mara says (calm) {Hi.}\n-> Mara says (calm) {Again.}';
  const findings = parseAndAudit(text);
  const names = new Set(findings.map((f) => f.lensName));
  names.forEach((name) => {
    assert.equal(['Spatial Optics', 'Temporal Pacing', 'Props', 'Acoustics & Voice', 'Blocks & Grammar'].includes(name), true);
  });
});

test('auditAuteurScript does not throw on a malformed parsed-script shape', () => {
  // @ts-expect-error intentionally passing a bad shape to prove the function is defensive
  assert.doesNotThrow(() => auditAuteurScript(undefined, 'anything'));
});

test('auditAuteurScript on an empty script returns an array and does not throw', () => {
  assert.doesNotThrow(() => parseAndAudit(''));
  const findings = parseAndAudit('');
  assert.equal(Array.isArray(findings), true);
});
