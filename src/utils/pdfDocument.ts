import type { SentenceSpan } from '../types';

export const PDF_BUNDLE_FILES = ['pdf.min.mjs', 'pdf.worker.min.mjs'] as const;

export interface PdfRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfWordBox {
  word: string;
  rect: PdfRect;
}

export interface PdfSentenceBox {
  index: number;
  pageNumber: number;
  text: string;
  words: PdfWordBox[];
  lineRects: PdfRect[];
}

export interface PdfPageLayout {
  pageNumber: number;
  width: number;
  height: number;
}

export interface PdfRenderTask {
  promise: Promise<void>;
  cancel: () => void;
}

export interface PdfPageProxy {
  getViewport: (opts: { scale: number }) => {
    width: number;
    height: number;
    scale: number;
    transform: number[];
  };
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
  render: (params: {
    canvas: HTMLCanvasElement;
    viewport: { width: number; height: number; scale: number; transform: number[] };
    transform?: number[];
  }) => PdfRenderTask;
}

export interface PdfDocumentProxy {
  numPages: number;
  getMetadata: () => Promise<{ info?: Record<string, unknown> }>;
  getPage: (pageNumber: number) => Promise<PdfPageProxy>;
  destroy: () => Promise<void>;
}

export interface LoadedPdfDocument {
  title: string;
  pageCount: number;
  pages: PdfPageLayout[];
  sentences: PdfSentenceBox[];
  sentenceSpans: SentenceSpan[];
  proxy: PdfDocumentProxy;
  destroy: () => Promise<void>;
}

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
  height?: number;
  width?: number;
}

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  Util: { transform: (m1: number[], m2: number[]) => number[] };
  getDocument: (src: { data: ArrayBuffer | Uint8Array }) => {
    promise: Promise<PdfDocumentProxy>;
  };
}

let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = (async () => {
      const moduleUrl = '/pdfjs/pdf.min.mjs';
      const mod = (await import(/* @vite-ignore */ moduleUrl)) as PdfJsModule;
      mod.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      return mod;
    })();
  }
  return pdfJsPromise;
}

function charWidthWeight(ch: string): number {
  if (ch === ' ') return 0.52;
  if (/[iljtfr.,:;!'|`()[\]]/.test(ch)) return 0.55;
  if (/[mwMW@%#]/.test(ch)) return 1.38;
  if (/[A-Z]/.test(ch)) return 1.12;
  return 1.0;
}

const ABBREV_RE = /^(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|fig|no|vol|eq|al|e\.g|i\.e)\.$/i;

function isSentenceEnd(word: string): boolean {
  if (!/[.!?]["'”’)\]]*$/.test(word)) return false;
  if (ABBREV_RE.test(word)) return false;
  if (/^[A-Z]\.$/.test(word)) return false;
  return true;
}

function mergeLineRects(words: PdfWordBox[]): PdfRect[] {
  if (words.length === 0) return [];
  const groups: PdfRect[][] = [];
  for (const w of words) {
    const r = w.rect;
    const prevGroup = groups[groups.length - 1];
    if (prevGroup) {
      const ref = prevGroup[prevGroup.length - 1];
      const sameLine = Math.abs(r.y - ref.y) < Math.max(0.008, Math.min(r.h, ref.h) * 0.55);
      const closeX = r.x >= ref.x - 0.01 && r.x - (ref.x + ref.w) < 0.08;
      if (sameLine && closeX) {
        prevGroup.push(r);
        continue;
      }
    }
    groups.push([r]);
  }
  return groups.map((g) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of g) {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    return {
      x: Math.max(0, minX - 0.002),
      y: Math.max(0, minY - 0.001),
      w: Math.min(1, maxX - minX + 0.004),
      h: Math.min(1, maxY - minY + 0.002),
    };
  });
}

interface RawWord {
  word: string;
  rect: PdfRect;
  baselineY: number;
  fontH: number;
  left: number;
}

export function buildPageSentences(
  items: PdfTextItem[],
  pageNumber: number,
  viewportWidth: number,
  viewportHeight: number,
  viewportTransform: number[],
  transformFn: (m1: number[], m2: number[]) => number[],
  startIndex: number
): PdfSentenceBox[] {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const rawWords: RawWord[] = [];

  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    if (!str.trim() || !Array.isArray(item.transform)) continue;

    const tx = transformFn(viewportTransform, item.transform);
    const fontH = Math.hypot(tx[2], tx[3]) || Math.abs(item.height || 12) || 12;
    const itemW = Math.max(2, Math.abs(item.width || str.length * fontH * 0.5));
    const itemLeft = tx[4];
    const itemTop = tx[5] - fontH * 0.86;
    const itemH = fontH * 1.16;

    const weights: number[] = [];
    let totalWeight = 0;
    for (let i = 0; i < str.length; i += 1) {
      const w = charWidthWeight(str[i]);
      weights.push(w);
      totalWeight += w;
    }
    const normTotal = totalWeight || 1;

    const cum: number[] = [0];
    for (let i = 0; i < weights.length; i += 1) {
      cum.push(cum[i] + weights[i]);
    }

    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(str)) !== null) {
      const word = m[0];
      const startFrac = cum[m.index] / normTotal;
      const endFrac = cum[m.index + word.length] / normTotal;
      const x = itemLeft + startFrac * itemW;
      const w = Math.max(2, (endFrac - startFrac) * itemW);

      rawWords.push({
        word,
        rect: {
          x: Math.max(0, Math.min(1, x / safeW)),
          y: Math.max(0, Math.min(1, itemTop / safeH)),
          w: Math.max(0.002, Math.min(1, w / safeW)),
          h: Math.max(0.006, Math.min(1, itemH / safeH)),
        },
        baselineY: tx[5],
        fontH,
        left: x,
      });
    }
  }

  if (rawWords.length === 0) return [];

  // Estimate typical line spacing so big vertical gaps or heading shifts cleanly start a new sentence
  const lineGaps: number[] = [];
  for (let i = 1; i < rawWords.length; i += 1) {
    const dy = Math.abs(rawWords[i].baselineY - rawWords[i - 1].baselineY);
    if (dy > 4 && dy < 60) lineGaps.push(dy);
  }
  lineGaps.sort((a, b) => a - b);
  const typicalGap = lineGaps.length ? lineGaps[Math.floor((lineGaps.length - 1) * 0.25)] : 14;
  const breakGap = Math.max(typicalGap * 1.65, 22);

  const sentences: PdfSentenceBox[] = [];
  let buf: PdfWordBox[] = [];

  const flush = () => {
    if (buf.length === 0) return;
    const text = buf.map((b) => b.word).join(' ').replace(/\s+/g, ' ').trim();
    if (text) {
      sentences.push({
        index: startIndex + sentences.length,
        pageNumber,
        text,
        words: buf,
        lineRects: mergeLineRects(buf),
      });
    }
    buf = [];
  };

  for (let i = 0; i < rawWords.length; i += 1) {
    const cur = rawWords[i];
    if (i > 0) {
      const prev = rawWords[i - 1];
      const dy = Math.abs(cur.baselineY - prev.baselineY);
      const heightShift = Math.abs(cur.fontH - prev.fontH) > Math.max(3, prev.fontH * 0.26);
      const jumpedColumnUp = prev.baselineY - cur.baselineY > 40;
      if (dy > breakGap || heightShift || jumpedColumnUp) {
        flush();
      }
    }

    // Rejoin hyphenated words broken across lines (e.g. "read-" + "ing")
    if (
      buf.length > 0 &&
      /[A-Za-z]-$/.test(buf[buf.length - 1].word) &&
      /^[a-z]/.test(cur.word) &&
      i > 0 &&
      Math.abs(cur.baselineY - rawWords[i - 1].baselineY) > 4
    ) {
      buf[buf.length - 1].word = buf[buf.length - 1].word.slice(0, -1) + cur.word;
    } else {
      buf.push({ word: cur.word, rect: cur.rect });
    }

    if (isSentenceEnd(cur.word)) {
      flush();
    }
  }
  flush();

  return sentences;
}

export async function loadPdfDocument(
  file: File,
  onProgress?: (page: number, total: number) => void
): Promise<LoadedPdfDocument> {
  const pdfjs = await loadPdfJs();
  const data = await file.arrayBuffer();

  let proxy: PdfDocumentProxy;
  try {
    proxy = await pdfjs.getDocument({ data }).promise;
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException') {
      throw new Error('This PDF is password-protected and cannot be opened directly.');
    }
    throw new Error('Could not open this PDF file. Please verify it is a valid PDF.');
  }

  const meta = await proxy.getMetadata().catch(() => ({ info: undefined }));
  const metaTitle =
    meta?.info && typeof meta.info.Title === 'string' && meta.info.Title.trim()
      ? meta.info.Title.trim()
      : '';
  const fallbackTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();

  const pages: PdfPageLayout[] = [];
  const sentences: PdfSentenceBox[] = [];

  for (let p = 1; p <= proxy.numPages; p += 1) {
    onProgress?.(p, proxy.numPages);
    const page = await proxy.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    pages.push({ pageNumber: p, width: vp.width, height: vp.height });

    const content = await page.getTextContent();
    const pageSentences = buildPageSentences(
      content.items || [],
      p,
      vp.width,
      vp.height,
      vp.transform,
      pdfjs.Util.transform,
      sentences.length
    );
    sentences.push(...pageSentences);
  }

  if (sentences.length === 0) {
    await proxy.destroy().catch(() => {});
    throw new Error(
      'No selectable text was found in this PDF. It may be a scanned image PDF without embedded text.'
    );
  }

  const sentenceSpans: SentenceSpan[] = sentences.map((s) => {
    let cursor = 0;
    const words = s.words.map((wb) => {
      const start = cursor;
      const end = start + wb.word.length;
      cursor = end + 1;
      return { word: wb.word, start, end };
    });
    return {
      index: s.index,
      text: s.text,
      paragraphIndex: s.pageNumber,
      words,
    };
  });

  return {
    title: metaTitle || fallbackTitle || 'PDF Document',
    pageCount: proxy.numPages,
    pages,
    sentences,
    sentenceSpans,
    proxy,
    destroy: () => proxy.destroy().catch(() => {}),
  };
}
