import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { ASK_ABOVE_WORDS, blocksToChapters, chaptersToText, countWords, decodeEntities, describeImport, htmlToBlocks, importedFromBlocks, importedFromEpub, importedFromPlainText, isChapterLine, limitScriptText, listZipEntries, pdfPagesToBlocks, readEpub, readZipEntry, resolveZipPath, textToBlocks, type PdfLine, separateNotes, importedFromHtml, numberedStarts, importedFromPdfPages } from './scriptImport.ts';

// ---- a ZIP and an EPUB made for the tests -----------------------------------------------------------------------------------

const crc = (data: Buffer): number => (typeof (zlib as unknown as { crc32?: (b: Buffer) => number }).crc32 === 'function' ? (zlib as unknown as { crc32: (b: Buffer) => number }).crc32(data) : 0);

/** A ZIP file of the given files, each deflated or stored. */
const makeZip = (files: Array<{ name: string; content: string | Buffer; store?: boolean }>): Uint8Array => {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const raw = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');
    const data = file.store ? raw : zlib.deflateRawSync(raw);
    const name = Buffer.from(file.name, 'utf8');
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(file.store ? 0 : 8, 8);
    local.writeUInt32LE(crc(raw), 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    const header = Buffer.alloc(46 + name.length);
    header.writeUInt32LE(0x02014b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(20, 6); header.writeUInt16LE(0x0800, 8); header.writeUInt16LE(file.store ? 0 : 8, 10);
    header.writeUInt32LE(crc(raw), 16); header.writeUInt32LE(data.length, 20); header.writeUInt32LE(raw.length, 24); header.writeUInt16LE(name.length, 28); header.writeUInt32LE(offset, 42);
    name.copy(header, 46);
    locals.push(local, data);
    central.push(header);
    offset += local.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end]));
};

const chapterHtml = (title: string, paragraphs: string[], tag = 'h2') => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title><style>p { margin: 0 }</style></head><body><${tag}>${title}</${tag}>${paragraphs.map((p) => `<p>${p}</p>`).join('')}</body></html>`;

const epub = (sections: Array<{ file: string; html: string; linear?: boolean }>, extra: { nav?: boolean } = {}): Uint8Array => makeZip([
  { name: 'mimetype', content: 'application/epub+zip', store: true },
  { name: 'META-INF/container.xml', content: '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
  {
    name: 'OEBPS/content.opf',
    content: `<?xml version="1.0"?><package><metadata><dc:title>The Harbour &amp; Other Tales</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest>${sections.map((s, i) => `<item id="s${i}" href="Text/${s.file}" media-type="application/xhtml+xml"/>`).join('')}${extra.nav ? '<item id="nav" href="Text/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' : ''}<item id="img" href="cover.jpg" media-type="image/jpeg"/></manifest><spine>${extra.nav ? '<itemref idref="nav"/>' : ''}${sections.map((s, i) => `<itemref idref="s${i}"${s.linear === false ? ' linear="no"' : ''}/>`).join('')}</spine></package>`,
  },
  ...(extra.nav ? [{ name: 'OEBPS/Text/nav.xhtml', content: '<html><body><nav><h1>Contents</h1><ol><li>One</li></ol></nav></body></html>' }] : []),
  ...sections.map((s) => ({ name: `OEBPS/Text/${s.file}`, content: s.html })),
]);

// ---- HTML ------------------------------------------------------------------------------------------------------------------

test('entities are decoded, named and numeric', () => {
  assert.equal(decodeEntities('Tom &amp; Jerry &lt;3 &#8220;hi&#8221; &#x2014; caf&eacute; &unknown;'), 'Tom & Jerry <3 “hi” — café &unknown;');
  assert.equal(decodeEntities('&#0; &#1114112;'), ' ');
});

test('HTML becomes paragraphs and headings, without scripts, styles, the head or navigation', () => {
  const blocks = htmlToBlocks('<html><head><title>x</title></head><body><nav><h1>Menu</h1></nav><h2 class="c">Chapter 1</h2><p>First <em>paragraph</em>,\n  spread over   two lines.</p><script>var a = "<p>no</p>";</script><div>Second<br/>with a break</div><p>Tom &amp; Jerry</p><!-- <p>hidden</p> --></body></html>');
  assert.deepEqual(blocks, [
    { kind: 'heading', level: 2, text: 'Chapter 1' },
    { kind: 'paragraph', text: 'First paragraph, spread over two lines.' },
    { kind: 'paragraph', text: 'Second\nwith a break' },
    { kind: 'paragraph', text: 'Tom & Jerry' },
  ]);
  assert.deepEqual(htmlToBlocks(''), []);
  assert.deepEqual(htmlToBlocks('<p>a < b</p>'), [{ kind: 'paragraph', text: 'a < b' }]);
  assert.deepEqual(htmlToBlocks('<ul><li>one</li><li>two</li></ul><table><tr><td>a</td><td>b</td></tr></table>').map((b) => b.text), ['one', 'two', 'a; b']);
});

// ---- chapters ------------------------------------------------------------------------------------------------------------------

test('chapter lines are short lines on their own, in English and Hindi, and sentences are not', () => {
  for (const line of ['Chapter 3', 'CHAPTER XII: The Harbour', 'Chapter Two', 'Part One', 'Prologue', 'Epilogue: after', 'Book II', 'Act I', 'Scene 4 - The Gate', 'अध्याय 2', 'अध्याय १: शुरुआत', 'Chapter 7.']) assert.equal(isChapterLine(line), true, line);
  for (const line of ['', 'Part of me wanted to leave.', 'Part did not matter', 'Act now, before it is too late.', 'The chapter ended.', 'Chapter 3 begins with a long sentence about the sea and the sky and the ships.', 'Introduction to the problem was long and tedious and went on for a very long time indeed, sadly.', 'Book mix of things']) assert.equal(isChapterLine(line), false, line);
});

test('chapters open at the headings of the document\'s chapter level, and deeper headings stay inside', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
  const blocks = importedFromBlocks('b.epub', 'epub', [
    { kind: 'heading', level: 1, text: 'THE HARBOUR' },
    { kind: 'paragraph', text: words(40) },
    { kind: 'heading', level: 2, text: 'Morning' }, { kind: 'paragraph', text: words(20) },
    { kind: 'heading', level: 2, text: 'Evening' }, { kind: 'paragraph', text: words(25) },
  ]);
  assert.equal(blocks.chapters.length, 3, 'level 2 repeats, so it is the chapter level; the one level-1 heading opens the first chapter');
  assert.deepEqual(blocks.chapters.map((c) => c.title), ['The Harbour', 'Morning', 'Evening']);
  const chapters = blocksToChapters([
    { kind: 'heading', level: 2, text: 'One' }, { kind: 'paragraph', text: words(12) }, { kind: 'heading', level: 3, text: 'A scene' }, { kind: 'paragraph', text: words(8) },
    { kind: 'heading', level: 2, text: 'TWO' }, { kind: 'paragraph', text: words(30) },
  ]);
  assert.deepEqual(chapters.map((c) => [c.title, c.words]), [['One', 22], ['Two', 30]]);
  assert.match(chapters[0].text, /^One\n\nword/);
  assert.ok(chapters[0].text.includes('\n\nA scene\n\n'), 'the deeper heading is a line of the chapter');
});

test('a document without headings is cut at lines like Chapter 3, and one without either is one chapter', () => {
  const body = (n: number) => `${'Some words here. '.repeat(n)}`.trim();
  const cut = blocksToChapters(textToBlocks(`Chapter 1\n\n${body(5)}\n\nChapter 2\n\n${body(7)}`));
  assert.deepEqual(cut.map((c) => c.title), ['Chapter 1', 'Chapter 2']);
  const single = blocksToChapters(textToBlocks(`${body(10)}\n\n${body(10)}`), { fallbackTitle: 'My book' });
  assert.equal(single.length, 1);
  assert.equal(single[0].title, 'My book');
  assert.deepEqual(blocksToChapters([]), []);
});

test('a plain text file is left as it is unless it has chapter lines, and a script keeps its own line breaks', () => {
  const script = 'Ravi: Hello.\nSage: Hi there.\n';
  const plain = importedFromPlainText('s.txt', script);
  assert.equal(plain.chapters.length, 1);
  assert.equal(plain.chapters[0].text, 'Ravi: Hello.\nSage: Hi there.');
  const book = importedFromPlainText('b.txt', `﻿${'Opening words. '.repeat(20)}\r\nChapter 1\r\nRavi: Hello.\r\nSage: Hi.\r\n\r\nChapter 2\r\nThe end.\r\n`);
  assert.deepEqual(book.chapters.map((c) => c.title), ['Opening', 'Chapter 1', 'Chapter 2']);
  assert.ok(book.chapters[1].text.includes('Ravi: Hello.\nSage: Hi.'));
  assert.equal(importedFromPlainText('e.txt', '   ').chapters.length, 0);
});

test('the chapters chosen become the text to load, and a long text is cut at a paragraph', () => {
  const chapters = [{ title: 'One', text: 'One\n\nAlpha.', words: 1 }, { title: 'Two', text: 'Two\n\nBeta.', words: 1 }, { title: 'Three', text: 'Three\n\nGamma.', words: 1 }];
  assert.equal(chaptersToText(chapters, [0, 2]), 'One\n\nAlpha.\n\n\nThree\n\nGamma.');
  assert.equal(chaptersToText(chapters), 'One\n\nAlpha.\n\n\nTwo\n\nBeta.\n\n\nThree\n\nGamma.');
  assert.equal(chaptersToText(chapters, []), chaptersToText(chapters), 'none named means all');
  const long = `${'a'.repeat(50)}\n\n${'b'.repeat(50)}\n\n${'c'.repeat(50)}`;
  const limited = limitScriptText(long, 120);
  assert.equal(limited.text, `${'a'.repeat(50)}\n\n${'b'.repeat(50)}`);
  assert.equal(limited.cut, long.length - limited.text.length);
  assert.deepEqual(limitScriptText('short', 100), { text: 'short', cut: 0 });
  assert.equal(countWords('नमस्ते दुनिया, hello  world'), 4);
  assert.ok(ASK_ABOVE_WORDS > 1000);
});

// ---- PDF -------------------------------------------------------------------------------------------------------------------

const lines = (texts: string[], start = 700, step = 14, x = 72, size = 11): PdfLine[] => texts.map((text, i) => ({ text, x, y: start - i * step, size }));

test('PDF lines are joined into paragraphs, hyphens are closed up and page numbers and running headers are dropped', () => {
  const page = (n: number, body: PdfLine[]): PdfLine[] => [{ text: 'THE HARBOUR - A Story', x: 72, y: 760, size: 9 }, ...body, { text: String(n), x: 300, y: 40, size: 9 }];
  const pages = [
    page(1, lines(['The morning train leaves the sta-', 'tion at six and nobody is late.', 'Everyone knows the way.'], 700)),
    page(2, [...lines(['It was a clear day.'], 700), ...lines(['A new paragraph starts after a gap.'], 640)]),
    page(3, lines(['The end of the story is here.'], 700)),
  ];
  const blocks = pdfPagesToBlocks(pages);
  assert.deepEqual(blocks.map((b) => b.text), [
    'The morning train leaves the station at six and nobody is late. Everyone knows the way.',
    'It was a clear day.',
    'A new paragraph starts after a gap.',
    'The end of the story is here.',
  ]);
  assert.ok(blocks.every((b) => b.kind === 'paragraph'));
});

test('an indented line after a sentence end, a big heading and a chapter line each start something new', () => {
  const page: PdfLine[] = [
    { text: 'A Title Page', x: 72, y: 720, size: 22 },
    ...lines(['The first paragraph ends here.', 'Indented start of the next one,', 'which carries on.'], 690).map((line, i) => (i === 1 ? { ...line, x: 90 } : line)),
    { text: 'Chapter 2', x: 72, y: 620, size: 11 },
  ];
  const blocks = pdfPagesToBlocks([page]);
  assert.deepEqual(blocks.map((b) => [b.kind, b.text]), [
    ['heading', 'A Title Page'], ['paragraph', 'The first paragraph ends here.'], ['paragraph', 'Indented start of the next one, which carries on.'], ['heading', 'Chapter 2'],
  ]);
  assert.deepEqual(pdfPagesToBlocks([]), []);
  assert.deepEqual(pdfPagesToBlocks([[{ text: '   ', x: 0, y: 0, size: 10 }]]), []);
});

// ---- ZIP and EPUB -----------------------------------------------------------------------------------------------------------

test('the entries of a ZIP are listed and read, deflated or stored', async () => {
  const zip = makeZip([{ name: 'a.txt', content: 'hello hello hello hello' }, { name: 'dir/b.txt', content: 'stored text', store: true }, { name: 'हिंदी.txt', content: 'नमस्ते' }]);
  const entries = listZipEntries(zip);
  assert.deepEqual(entries.map((e) => e.name), ['a.txt', 'dir/b.txt', 'हिंदी.txt']);
  assert.deepEqual(entries.map((e) => e.method), [8, 0, 8]);
  const read = async (name: string) => new TextDecoder().decode(await readZipEntry(zip, entries.find((e) => e.name === name)!));
  assert.equal(await read('a.txt'), 'hello hello hello hello');
  assert.equal(await read('dir/b.txt'), 'stored text');
  assert.equal(await read('हिंदी.txt'), 'नमस्ते');
});

test('a file that is not a ZIP, a damaged one and an encrypted one are said so', async () => {
  assert.throws(() => listZipEntries(new Uint8Array(100)), /not a ZIP/);
  assert.throws(() => listZipEntries(new TextEncoder().encode('plain text')), /not a ZIP/);
  const zip = makeZip([{ name: 'a.txt', content: 'x' }]);
  const broken = zip.slice();
  broken[broken.length - 22 + 16] = 0xff; broken[broken.length - 22 + 17] = 0x7f; // the directory offset points into nothing
  assert.throws(() => listZipEntries(broken), /damaged/);
  const encrypted = zip.slice();
  const flagAt = encrypted.length - 22 - 46 - 'a.txt'.length + 8;
  encrypted[flagAt] |= 1;
  assert.throws(() => listZipEntries(encrypted), /encrypted/);
  const entry = listZipEntries(zip)[0];
  await assert.rejects(readZipEntry(zip, { ...entry, method: 99 }), /compression method/);
  await assert.rejects(readZipEntry(zip, { ...entry, size: 50 * 1024 * 1024 }), /larger than/);
  await assert.rejects(readZipEntry(zip, { ...entry, offset: 3 }), /damaged/);
});

test('links inside an archive are resolved against the file that holds them', () => {
  assert.equal(resolveZipPath('OEBPS/content.opf', 'Text/ch1.xhtml'), 'OEBPS/Text/ch1.xhtml');
  assert.equal(resolveZipPath('OEBPS/Text/ch1.xhtml', '../Images/a%20b.png#x'), 'OEBPS/Images/a b.png');
  assert.equal(resolveZipPath('content.opf', 'ch1.xhtml'), 'ch1.xhtml');
  assert.equal(resolveZipPath('OEBPS/content.opf', '/abs/ch.xhtml'), 'abs/ch.xhtml');
  assert.equal(resolveZipPath('a/b.opf', '100%.xhtml'), 'a/100%.xhtml', 'a stray percent sign does not throw');
});

test('an EPUB is read in its reading order, without the navigation file or sections that are not linear, with its title and author', async () => {
  const one = chapterHtml('One', ['The first chapter has some words in it.', 'And a second paragraph &amp; more.']);
  const two = chapterHtml('Two', ['The second chapter is here too, with words.']);
  const book = await readEpub(epub([{ file: 'ch1.xhtml', html: one }, { file: 'ch2.xhtml', html: two }, { file: 'extra.xhtml', html: chapterHtml('Copyright', ['All rights reserved by nobody at all.']), linear: false }], { nav: true }));
  assert.equal(book.title, 'The Harbour & Other Tales');
  assert.equal(book.author, 'A. Writer');
  assert.deepEqual(book.sections.map((s) => s.path), ['OEBPS/Text/ch1.xhtml', 'OEBPS/Text/ch2.xhtml']);
  const imported = importedFromEpub('book.epub', book);
  assert.deepEqual(imported.chapters.map((c) => c.title), ['One', 'Two']);
  assert.equal(imported.words, 22, 'the words of the paragraphs, not of the chapter titles');
  assert.equal(imported.title, 'The Harbour & Other Tales');
  assert.match(describeImport(imported), /^"The Harbour & Other Tales" by A\. Writer: \d+ words in 2 chapters\.$/);
  assert.ok(imported.chapters[0].text.includes('And a second paragraph & more.'));
});

test('an EPUB whose sections carry no headings gets a chapter for each section, and one with no text is refused', async () => {
  const plain = (words: string) => `<html><body><p>${words}</p></body></html>`;
  const book = await readEpub(epub([{ file: 'a.xhtml', html: plain('alpha beta gamma delta epsilon zeta eta theta iota kappa') }, { file: 'b.xhtml', html: plain('one two three four five six seven eight nine ten eleven') }]));
  const imported = importedFromEpub('x.epub', book);
  assert.deepEqual(imported.chapters.map((c) => c.title), ['Section 1', 'Section 2']);
  assert.match(imported.notes[0], /no chapter headings/);
  await assert.rejects(readEpub(epub([{ file: 'a.xhtml', html: '<html><body><img src="a.jpg"/></body></html>' }])), /No text was found/);
  await assert.rejects(readEpub(makeZip([{ name: 'a.txt', content: 'x' }])), /missing "META-INF\/container.xml"/);
  await assert.rejects(readEpub(makeZip([{ name: 'META-INF/container.xml', content: '<container/>' }])), /no package file/);
});

test('a page that starts a new sentence starts a new paragraph in any script, and only a lowercase Latin letter goes on with the sentence before', () => {
  const page = (...texts: string[]) => texts.map((text, index) => ({ text, x: 72, y: 700 - index * 16, size: 11 }));
  const blocks = (first: string, second: string) => pdfPagesToBlocks([page(first), page(second)]).map((block) => (block.kind === 'paragraph' ? block.text : `# ${block.text}`));
  assert.deepEqual(blocks('The river was calm.', 'आज सुबह मौसम बहुत सुंदर है।'), ['The river was calm.', 'आज सुबह मौसम बहुत सुंदर है।'], 'a Hindi page after a finished sentence is a new paragraph');
  assert.deepEqual(blocks('આજે સવારે હવામાન ખૂબ સરસ છે.', 'અમે બધા બજારમાં ગયા.'), ['આજે સવારે હવામાન ખૂબ સરસ છે.', 'અમે બધા બજારમાં ગયા.']);
  assert.deepEqual(blocks('He walked to the', 'harbour and sat down.'), ['He walked to the harbour and sat down.'], 'a sentence that was not finished goes on');
  assert.deepEqual(blocks('He said so.', 'and then left.'), ['He said so. and then left.'], 'a lowercase Latin letter goes on with the sentence before');
  assert.deepEqual(blocks('It was late.', 'The next day was bright.'), ['It was late.', 'The next day was bright.']);
});

test('chapter lines in Gujarati are found like the Hindi ones', () => {
  for (const line of ['પ્રકરણ 3', 'પ્રકરણ ૩', 'અધ્યાય 2: શરૂઆત', 'ભાગ ૧', 'प्रकरण 5']) assert.equal(isChapterLine(line), true, line);
  assert.equal(isChapterLine('પ્રકરણ ખૂબ મોટું છે અને બધાને ગમ્યું.'), false);
});

test('a running header that a scan reads a little differently on every page is dropped, and a one-off top line is kept (APP-453)', () => {
  const headers = ["WITH SRI SANKARA'S COMMENTARY.", "WITH SKI sankaka's commextaky.", "WITH SHI SANKAHA'S COMMENTARY.", "WITH SRI SANKARA's COMMKNTAKY.", "WITH SKI SANKAKA'S COMMENTARY.", "WITH SHI sankaha's commkntary."];
  const bodies = [
    ['The teacher speaks to the pupil about the nature of the', 'Self which is not an agent of any action.'],
    ['It is said that the Self is neither born nor does it die,', 'and that it is without a beginning.'],
    ['All the texts agree that knowledge alone brings release', 'from the bonds of the world.'],
    ['The pupil asks who impels the mind to think and who', 'sets the breath to its work.'],
    ['The answer is that the Self is the ear of the ear and', 'the mind of the mind.'],
    ['Therefore the wise man gives up the world and', 'becomes immortal.'],
  ];
  const pages: PdfLine[][] = bodies.map((body, i) => [
    { text: `${headers[i]} ${10 + i * 2}`, x: 72, y: 760, size: 9 },
    ...(i === 3 ? [{ text: 'A One-Off Title For This Page', x: 72, y: 740, size: 9 }] : []),
    ...lines(body, 700),
  ]);
  const text = pdfPagesToBlocks(pages).map((b) => b.text).join(' ');
  assert.ok(!/commentary|commextaky|commkntary|commkntakY/i.test(text), `a header is left: ${text}`);
  assert.ok(!/SANKAR|SANKAK|SANKAH/i.test(text), 'no header words left');
  assert.ok(text.includes('A One-Off Title For This Page'), 'a line that does not repeat is kept');
  assert.ok(text.includes('Self which is not an agent of any action.'), 'body text is kept');
  assert.ok(text.includes('from the bonds of the world.'));
});

test('a short book with few pages does not lose lines that merely look alike', () => {
  const pages: PdfLine[][] = [0, 1, 2].map((i) => [{ text: `Chapter ${['One', 'Two', 'Three'][i]} begins here`, x: 72, y: 760, size: 9 }, ...lines([`Body text number ${i} of the story goes on.`], 700)]);
  const text = pdfPagesToBlocks(pages).map((b) => b.text).join(' ');
  assert.ok(text.includes('Chapter One begins here') && text.includes('Chapter Three begins here'));
});

// ---- notes, verse, tables and what is not the book (APP-141) -----------------------------------------------------------------------

test('the cells of a table row make one line, whatever they hold', () => {
  const blocks = htmlToBlocks('<table><tr><th><p>Year</p></th><th><p>Ships</p></th></tr><tr><td>1820</td><td><p>412</p><p>sail</p></td></tr></table><p>After.</p>');
  assert.deepEqual(blocks.map((block) => block.text), ['Year; Ships', '1820; 412 sail', 'After.']);
});

test('verse keeps its lines together and a blank line between stanzas', () => {
  const boxed = htmlToBlocks('<div class="stanza"><div class="line">The tide goes out,</div><div class="line">And leaves the boats;</div></div><div class="stanza"><div class="line">The pilot waits.</div></div>');
  assert.deepEqual(boxed.map((block) => block.text), ['The tide goes out,\nAnd leaves the boats;', 'The pilot waits.']);
  const broken = htmlToBlocks('<div>First line,<br/>\n<br/>     Second stanza,<br/> its next line.</div>');
  assert.deepEqual(broken.map((block) => block.text), ['First line,\n\nSecond stanza,\nits next line.']);
});

test('footnotes leave the text with their numbers, and links that are not note numbers stay', () => {
  const { html, notes } = separateNotes('<p>Measured.<a epub:type="noteref" href="#n1"><sup>1</sup></a> Found.<sup><a href="#footnote-2" id="footnote-ref-2">[2]</a></sup> See <a href="#c2">chapter two</a> and page <a href="#p12">12</a>.</p>'
    + '<aside epub:type="footnote" id="n1"><p>The survey.</p></aside><ol><li id="footnote-2"><p>The minute book. <a href="#footnote-ref-2">↑</a></p></li></ol>');
  assert.deepEqual(notes, ['The survey.', 'The minute book.']);
  assert.deepEqual(htmlToBlocks(html).map((block) => block.text), ['Measured. Found. See chapter two and page 12.']);
});

test('notes a book already keeps under their own heading stay there with their numbers, also in the files that follow', () => {
  const first = separateNotes('<h2>Footnotes</h2><p class="footnote"><a id="fn1"/> <a href="c1.html#fnref1">[1]</a> What, says he.</p><p>A second paragraph of it.</p>');
  assert.equal(first.ownNotes, true);
  assert.deepEqual(first.notes, []);
  const next = separateNotes('<p class="footnote"><a href="c1.html#fnref2">[2]</a> The next one.</p>', first.ownNotes);
  assert.deepEqual(next.notes, []);
  assert.deepEqual(htmlToBlocks(next.html).map((block) => block.text), ['[2] The next one.']);
});

test('a Word import puts the notes last and leaves out a contents page and Gutenberg pages', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
  const script = importedFromHtml('a.docx', 'docx', `<div class="pg-boilerplate pgheader"><div><p>The Project Gutenberg licence.</p></div></div><h1>Contents</h1><p>Chapter 1</p><h1>Chapter 1</h1><p>${words(8)}<sup><a href="#footnote-1">[1]</a></sup></p><h1>Chapter 2</h1><p>${words(5)}</p><ol><li id="footnote-1"><p>The note.</p></li></ol>`);
  assert.deepEqual(script.chapters.map((chapter) => chapter.title), ['Chapter 1', 'Chapter 2', 'Footnotes']);
  assert.doesNotMatch(script.chapters.map((chapter) => chapter.text).join(' '), /Gutenberg|\[1\]/);
  assert.match(script.notes.join(' '), /Left out as not part of the text: "Contents"\..*1 footnote was taken out/);
});

test('a PDF of notes keeps headings and indented lines apart without blank gaps (APP-1298)', () => {
  const pages: PdfLine[][] = [[
    { text: 'Lighting Notes', x: 72, y: 740, size: 11 },
    { text: 'Cyan key from left window', x: 96, y: 726, size: 11 },
    { text: 'Warm practical lamp behind desk', x: 96, y: 712, size: 11 },
    { text: 'Camera Setup', x: 72, y: 698, size: 11 },
    { text: '50mm anamorphic locked tripod', x: 96, y: 684, size: 11 },
  ]];
  const blocks = pdfPagesToBlocks(pages);
  assert.ok(blocks.length >= 4, `expected headings and notes separated, got: ${JSON.stringify(blocks)}`);
  assert.equal(blocks[0].text, 'Lighting Notes');
  assert.match(blocks[1].text, /Cyan key from left window/);
  assert.ok(blocks.some((b) => b.text === 'Camera Setup'));
  assert.ok(blocks.some((b) => b.text === '50mm anamorphic locked tripod'));
});

test('a heading in capitals keeps its Roman numerals in capitals and leaves words that only look like one', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
  const titles = ['BOOK II.', 'BOOK XIV', 'CHAPTER C', 'XII. THE RETURN', 'THE MIX OF ALL', "I'M HERE AT LAST"];
  const script = importedFromHtml('a.docx', 'docx', titles.map((title) => `<h1>${title}</h1><p>${words(5)}</p>`).join(''));
  assert.deepEqual(script.chapters.map((chapter) => chapter.title), ['Book II.', 'Book XIV', 'Chapter C', 'XII. The Return', 'The Mix Of All', "I'm Here At Last"]);
});

test('a book that only numbers its parts is cut at the numbers; a numbered list and stray numbers are not', () => {
  const part = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
  const book = importedFromPlainText('a.txt', ['I.', part, 'II.', part, 'III.', part].join('\n\n'));
  assert.deepEqual(book.chapters.map((chapter) => chapter.title), ['I.', 'II.', 'III.']);
  assert.deepEqual(numberedStarts(['1', 'eggs', '2', 'milk', '3', 'bread']), [], 'a list holds too little under each number');
  assert.deepEqual(numberedStarts(['II', part, 'III', part, 'IV', part]), [], 'the count must start at one');
  const pages = ['I', 'II', 'III'].map((numeral) => [
    { text: numeral, x: 290, y: 780, size: 11 },
    ...Array.from({ length: 8 }, (_, i) => ({ text: 'The harbour of the old town had been silting for a generation.', x: 72, y: 740 - i * 16, size: 11 })),
  ]);
  assert.deepEqual(importedFromPdfPages('a.pdf', pages).chapters.map((chapter) => chapter.title), ['I', 'II', 'III']);
});

test('a Word heading that only talks about footnotes is not taken as the notes section', () => {
  const script = importedFromHtml('a.docx', 'docx', '<h1>Elements</h1><h2><a id="_Toc1"></a>Footnotes &amp; Endnotes</h2><p>Text with a note.<sup><a href="#footnote-2" id="footnote-ref-2">[1]</a></sup></p><ol><li id="footnote-2"><p> The note itself. <a href="#footnote-ref-2">↑</a></p></li></ol>');
  assert.equal(script.chapters.at(-1)?.title, 'Footnotes');
  assert.equal(script.chapters.at(-1)?.text, 'Footnotes\n\nThe note itself.');
  assert.ok(!script.chapters[0].text.includes('The note itself'));
  assert.ok(!script.chapters[0].text.includes('[1]'));
  for (const heading of ['<h2>FOOTNOTES:</h2>', '<h2><a id="x"></a>Endnotes</h2>', '<h2>Footnotes to Chapter 2</h2>']) {
    assert.equal(separateNotes(heading + '<p class="footnote">Kept.</p>').ownNotes, true, heading);
  }
});

test('a Word contents list is not read, and a drop cap is joined to its word', () => {
  const script = importedFromHtml('a.docx', 'docx', '<p>See below.</p><p><a href="#_Toc1">Opening\t1</a></p><p><a href="#_Toc2">The end\tiv</a></p><p>D</p><p>rop caps start here.</p><p>A</p><p> long time ago.</p><p><a href="#_Toc2">the end of the book</a></p>');
  const text = script.chapters.map((chapter) => chapter.text).join('\n\n');
  assert.ok(!text.includes('Opening'));
  assert.ok(text.includes('Drop caps start here.'));
  assert.ok(text.includes('A long time ago.'));
  assert.ok(text.includes('the end of the book'));
});
