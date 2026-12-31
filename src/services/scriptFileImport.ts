// Reading a DOCX, PDF or EPUB file into text for ScriptFlow and the Voice page (research F4). Browser only: mammoth reads a DOCX, pdf.js a PDF,
// and an EPUB is a ZIP that scriptImport.ts opens itself. The rules that turn their output into chapters are in scriptImport.ts.
import mammoth from 'mammoth/mammoth.browser';
import { getPdfJsLib } from './pdfParsingService';
import {
  IMPORT_LIMITS, importedFromHtml, importedFromEpub, importedFromPdfPages, importedFromPlainText, readEpub,
  type ImportedScript, type PdfLine,
} from './scriptImport';
import { pdfItemsToLines, type PdfItem } from './pdfLayout';
import { dropPageNumbers, isScreenplay, screenplayText } from './pdfScript';
import { flattenPaper, removeRules, removeSpecks } from './scanCleanup';
import { MAX_OCR_PAGES, OCR_ALL_LANGUAGES, OCR_DPI, OCR_SAMPLE_PAGES, OCR_SAMPLE_TRIES, SCANNED_PDF_MESSAGE, chooseOcrLanguages, describeOcrRead, ocrLinesToPdfLines, type OcrLine } from './ocrText';

/** A PDF with no text at all: its pages are pictures (a scan). The caller can offer OCR (scriptOcrFlow.ts) and read the file again with an OCR engine. */
export class ScannedPdfError extends Error {
  readonly pages: number;
  constructor(pages: number) {
    super(SCANNED_PDF_MESSAGE);
    this.name = 'ScannedPdfError';
    this.pages = pages;
  }
}

/** What reads a page picture for a scan: the offline OCR of the desktop app. */
export type OcrEngine = {
  /** `languages` is written like "eng+hin+guj" (the OCR's own default when left out). */
  readPage: (png: Uint8Array, languages?: string) => Promise<{ lines: OcrLine[]; confidence: number }>;
  onProgress?: (done: number, total: number) => void;
  /** True once the person has stopped the reading. */
  stopped?: () => boolean;
};
export type ReadOptions = { ocr?: OcrEngine };

/** What the import buttons accept: the plain text formats they always did, and the three book formats. */
export const SCRIPT_IMPORT_ACCEPT = '.txt,.md,.fountain,.docx,.pdf,.epub,text/plain';
export const BOOK_EXTENSIONS = ['docx', 'pdf', 'epub'] as const;
export const isBookFileName = (name: string): boolean => BOOK_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(`.${extension}`));

const MAX_PDF_PAGES = 2500;

const extensionOf = (name: string) => (name.lastIndexOf('.') >= 0 ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '');

type PdfPageLike = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<unknown> };
};

/** A page drawn as a PNG picture at the resolution the OCR reads, its specks removed when it is speckled, with its height in pixels. */
const pageToPng = async (page: PdfPageLike): Promise<{ png: Uint8Array; height: number; cleaned: boolean }> => {
  const viewport = page.getViewport({ scale: OCR_DPI / 72 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This computer could not draw the page to read it.');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport }).promise;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const flattened = flattenPaper(pixels);
  const cleaned = removeSpecks(pixels) > 0;
  const ruled = removeRules(pixels) > 0;
  if (flattened || cleaned || ruled) context.putImageData(pixels, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The page could not be turned into a picture.');
  const height = canvas.height;
  canvas.width = 0;
  canvas.height = 0;
  return { png: new Uint8Array(await blob.arrayBuffer()), height, cleaned };
};

/** The pages of a scan read one by one by the OCR, and cut into paragraphs and chapters by the rules of a PDF that has a text layer. */
const readPdfByOcr = async (file: File, pdf: { numPages: number; getPage: (number: number) => Promise<unknown> }, ocr: OcrEngine): Promise<ImportedScript> => {
  const total = Math.min(pdf.numPages, MAX_OCR_PAGES);
  const pages: PdfLine[][] = [];
  const confidences: number[] = [];
  let speckled = 0;
  let empty = 0;
  // The language of the book (APP-551): the first pages with text are read with all three languages, and the script of what comes out decides whether
  // the whole book is read in one language alone (a page of Hindi or Gujarati read with all three has junk Latin and wrong-script letters in it).
  const sampled = new Map<number, { result: { lines: OcrLine[]; confidence: number }; height: number; cleaned: boolean }>();
  const sampleTexts: string[] = [];
  for (let number = 1; number <= Math.min(total, OCR_SAMPLE_TRIES) && sampleTexts.length < OCR_SAMPLE_PAGES; number += 1) {
    if (ocr.stopped?.()) throw new Error('Reading the scanned pages was stopped.');
    const picture = await pageToPng((await pdf.getPage(number)) as PdfPageLike);
    const result = await ocr.readPage(picture.png);
    sampled.set(number, { result, height: picture.height, cleaned: picture.cleaned });
    sampleTexts.push(result.lines.map((line) => line.text).join(' '));
  }
  const choice = chooseOcrLanguages(sampleTexts);
  const single = choice.languages !== OCR_ALL_LANGUAGES;
  for (let number = 1; number <= total; number += 1) {
    if (ocr.stopped?.()) throw new Error('Reading the scanned pages was stopped.');
    const known = sampled.get(number);
    let result: { lines: OcrLine[]; confidence: number };
    let height: number;
    let cleaned: boolean;
    if (known && !single) ({ result, height, cleaned } = known);
    else {
      const picture = await pageToPng((await pdf.getPage(number)) as PdfPageLike);
      result = await ocr.readPage(picture.png, single ? choice.languages : undefined);
      height = picture.height; cleaned = picture.cleaned;
    }
    pages.push(ocrLinesToPdfLines(result.lines, height));
    confidences.push(result.confidence);
    if (!result.lines.length) empty += 1;
    if (cleaned) speckled += 1;
    ocr.onProgress?.(number, total);
  }
  const notes = describeOcrRead(total, confidences, pdf.numPages > total ? total : undefined);
  if (choice.note) notes.push(choice.note);
  if (speckled) notes.push(`Specks of dirt were removed from ${speckled} page${speckled === 1 ? '' : 's'} before reading.`);
  if (empty && empty < total) notes.push(`No text was found on ${empty} page${empty === 1 ? '' : 's'} (blank, only a picture, or too hard to read).`);
  const script = importedFromPdfPages(file.name, pages, notes);
  if (!script.words) throw new Error('The OCR found no text on these pages. A very faint, crooked or crowded page, or a language other than English, Hindi and Gujarati, cannot be read.');
  return script;
};

const readPdf = async (file: File, options: ReadOptions = {}): Promise<ImportedScript> => {
  const pdfjs = await getPdfJsLib();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), disableWorker: true }).promise;
  const count = Math.min(pdf.numPages, MAX_PDF_PAGES);
  const pages: PdfLine[][] = [];
  for (let number = 1; number <= count; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    pages.push(pdfItemsToLines((content.items || []) as PdfItem[]));
  }
  const notes = pdf.numPages > count ? [`Only the first ${count} of ${pdf.numPages} pages were read.`] : [];
  const kept = dropPageNumbers(pages.filter((lines) => lines.length));
  // A screenplay keeps character and speech on their own lines; running text is joined into paragraphs.
  const script: ImportedScript = isScreenplay(kept)
    ? { ...importedFromPlainText(file.name, screenplayText(kept, { tags: false })), kind: 'pdf', notes }
    : importedFromPdfPages(file.name, kept, notes);
  if (!script.words) {
    if (!options.ocr) throw new ScannedPdfError(pdf.numPages);
    return readPdfByOcr(file, pdf, options.ocr);
  }
  return script;
};

const readDocx = async (file: File): Promise<ImportedScript> => {
  const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const script = importedFromHtml(file.name, 'docx', result.value || '');
  if (!script.words) throw new Error('No text was found in this Word file.');
  return script;
};

/** The text of a DOCX, PDF or EPUB (or a text file) cut into chapters, or a sentence that says why it could not be read. */
export const readScriptFile = async (file: File, options: ReadOptions = {}): Promise<ImportedScript> => {
  if (file.size > IMPORT_LIMITS.fileBytes) throw new Error(`"${file.name}" is larger than ${Math.round(IMPORT_LIMITS.fileBytes / 1048576)} MB. Import a part of it.`);
  const extension = extensionOf(file.name);
  try {
    if (extension === 'docx') return await readDocx(file);
    if (extension === 'pdf') return await readPdf(file, options);
    if (extension === 'epub') return importedFromEpub(file.name, await readEpub(new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    if (error instanceof ScannedPdfError) throw error;
    if (error && typeof error === 'object' && (error as { name?: string }).name === 'PasswordException') throw new Error('This PDF is password-protected. Please export an unprotected PDF.');
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(/^No text|^The |^This |^Reading |^"/.test(message) ? message : `"${file.name}" could not be read: ${message}`);
  }
  return importedFromPlainText(file.name, await file.text());
};
