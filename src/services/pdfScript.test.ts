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

test('as many names as speech lines: the speech column is still the one further left', () => {
  // A short script: every speech is one line, so both columns are equally common and the name comes first.
  const pages = [[line(86, 700, 'INT. KITCHEN - DAY'), line(86, 680, 'She waits.'), line(86, 660, 'INT. HALL - DAY'),
    line(245, 640, 'MIRA'), line(158, 626, 'You said you would call.'), line(245, 600, 'DEV'), line(158, 586, 'I did call.'),
    line(245, 560, 'MIRA'), line(158, 546, 'When?'), line(374, 520, 'CUT TO:')]];
  const tagged = screenplayText(pages, { tags: true });
  assert.match(tagged, /\[CHARACTER\] MIRA\n\[DIALOGUE\] You said you would call\./);
  assert.match(tagged, /\[CHARACTER\] DEV\n\[DIALOGUE\] I did call\./);
});

test('dual-column dialogue table rows expand into sequential speaker blocks', () => {
  const dualPage = [
    line(108, 700, 'INT. HALL - NIGHT'),
    line(108, 680, 'They shout at once.'),
    { x: 180, y: 650, size: 12, text: 'MINA; RAVI', table: true },
    { x: 140, y: 636, size: 12, text: 'Stop right there!; Wait for me!', table: true },
    { x: 140, y: 622, size: 12, text: 'Now!; Okay!', table: true },
    line(108, 590, 'Silence.'),
  ];
  const tagged = screenplayText([dualPage], { tags: true });
  assert.match(tagged, /\[CHARACTER\] MINA\n\[DIALOGUE\] Stop right there!\nNow!/);
  assert.match(tagged, /\[CHARACTER\] RAVI\n\[DIALOGUE\] Wait for me!\nOkay!/);
});

test('dual-column dialogue lines sharing a baseline expand left speaker then right speaker', () => {
  const dualPage = [
    line(108, 700, 'INT. STATION - DAY'),
    line(108, 680, 'Trains roar past.'),
    line(160, 650, 'ALICE'),
    line(360, 650, 'BOB'),
    line(140, 636, 'Hold the door!'),
    line(340, 636, 'I am running!'),
    line(108, 600, 'The doors shut.'),
  ];
  const tagged = screenplayText([dualPage], { tags: true });
  assert.match(tagged, /\[CHARACTER\] ALICE\n\[DIALOGUE\] Hold the door!/);
  assert.match(tagged, /\[CHARACTER\] BOB\n\[DIALOGUE\] I am running!/);
});
