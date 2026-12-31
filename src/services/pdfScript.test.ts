import test from 'node:test';
import assert from 'node:assert/strict';
import { isScreenplay, screenplayText, dropPageNumbers } from './pdfScript.ts';

const line = (x: number, y: number, text: string) => ({ x, y, size: 12, text });
const page = [
  line(540, 750, '1.'),
  line(108, 700, 'INT. KITCHEN - DAY'),
  line(108, 670, 'Mina looks out at the'),
  line(108, 656, 'garden.'),
  line(266, 630, 'MINA'),
  line(223, 616, '(quietly)'),
  line(180, 602, 'You said you would be'),
  line(180, 588, 'back before the rain.'),
  line(266, 560, 'RAVI'),
  line(180, 546, 'I said I would try.'),
];

test('a screenplay is told from a book', () => {
  assert.equal(isScreenplay([page]), true);
  assert.equal(isScreenplay([[line(72, 700, 'Chapter 1'), line(72, 670, 'The boat left at dawn and nobody'), line(72, 656, 'saw it go.'), line(90, 642, 'By noon the wind had turned.')]]), false);
});

test('a page number at the edge of a page is dropped, a number inside the text is not', () => {
  const [kept] = dropPageNumbers([[line(540, 750, '2.'), line(72, 700, 'Room'), line(72, 680, '12'), line(72, 660, 'was empty.')]]);
  assert.deepEqual(kept.map((entry) => entry.text), ['Room', '12', 'was empty.']);
});

test('character and dialogue stay on their own lines, tagged for Project work and plain elsewhere', () => {
  const pages = dropPageNumbers([page]);
  assert.match(screenplayText(pages, { tags: true }), /\[SCENE\] INT\. KITCHEN - DAY\n[\s\S]*\[CHARACTER\] MINA\n\(quietly\)/);
  assert.equal(screenplayText(pages, { tags: false }), 'INT. KITCHEN - DAY\n\nMina looks out at the garden.\n\nMINA\n(quietly)\nYou said you would be back before the rain.\n\nRAVI\nI said I would try.');
});

test('a list of the cast is left out of Project work only, and the scenes after it stay', () => {
  const pages = [[line(108, 700, 'INT. STAGE - NIGHT'), line(266, 680, 'MINA'), line(180, 660, 'Lights.'), line(180, 650, 'More lights.'), line(180, 645, 'All of them.'), line(108, 640, 'CAST LIST'), line(108, 620, 'MINA - the gardener'), line(108, 600, 'INT. STAGE - LATER'), line(266, 580, 'MINA'), line(180, 560, 'Again.')]];
  const tagged = screenplayText(pages, { tags: true });
  assert.doesNotMatch(tagged, /gardener/);
  assert.match(tagged, /\[SCENE\] INT\. STAGE - LATER/);
  assert.match(screenplayText(pages, { tags: false }), /gardener/);
});
