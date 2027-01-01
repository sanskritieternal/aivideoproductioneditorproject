import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countDocumentScenes,
  extractDialogueLines,
  listDocumentSpeakers,
  parseScriptToDocument,
  serializeScriptDocument,
} from './scriptDocument.ts';

test('parseScriptToDocument reads plain screenplay blocks with scenes and speakers', () => {
  const raw = [
    'INT. CAFE - DAY',
    'Rain taps the glass.',
    '',
    'MINA',
    '(softly)',
    'You came back.',
    '',
    'RAVI',
    'Always.',
    '',
    'CUT TO:',
  ].join('\n');

  const doc = parseScriptToDocument(raw, { title: 'Rain', source: 'auteur', updatedAt: '2027-01-01T00:00:00Z' });
  assert.equal(doc.version, 1);
  assert.equal(doc.title, 'Rain');
  assert.equal(doc.source, 'auteur');
  assert.equal(countDocumentScenes(doc), 1);
  assert.deepEqual(listDocumentSpeakers(doc), ['MINA', 'RAVI']);
  assert.deepEqual(extractDialogueLines(doc), [
    { speaker: 'MINA', text: 'You came back.', sceneNumber: 1 },
    { speaker: 'RAVI', text: 'Always.', sceneNumber: 1 },
  ]);
  assert.equal(doc.blocks.at(-1)?.kind, 'transition');
});

test('parseScriptToDocument round-trips tagged screenplay text cleanly', () => {
  const tagged = [
    '[SCENE] EXT. ROOFTOP - NIGHT',
    '',
    '[ACTION] City lights flicker below.',
    '',
    '[CHARACTER] ALICE',
    '[DIALOGUE] Look up.',
  ].join('\n');

  const doc = parseScriptToDocument(tagged, { source: 'project-hub', updatedAt: '2027-01-01T00:00:00Z' });
  assert.equal(countDocumentScenes(doc), 1);
  assert.equal(serializeScriptDocument(doc, { tags: true }), tagged);
  assert.match(serializeScriptDocument(doc, { tags: false }), /EXT\. ROOFTOP - NIGHT\n\nCity lights flicker below\.\n\nALICE\nLook up\./);
});
