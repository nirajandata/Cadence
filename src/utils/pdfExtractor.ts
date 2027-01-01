export const PDF_BUNDLE_FILES = ['pdf.min.mjs', 'pdf.worker.min.mjs'] as const;

export interface ExtractedPdfPage {
  pageNumber: number;
  paragraphs: string[];
}

export interface ExtractedPdfResult {
  title: string;
  pageCount: number;
  pages: ExtractedPdfPage[];
  text: string;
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
  getDocument: (src: { data: ArrayBuffer | Uint8Array; url?: string }) => {
    promise: Promise<{
      numPages: number;
      getMetadata: () => Promise<{ info?: Record<string, unknown> }>;
      getPage: (pageNumber: number) => Promise<{
        getTextContent: () => Promise<{ items: PdfTextItem[] }>;
      }>;
      destroy: () => Promise<void>;
    }>;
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

function appendWrappedText(target: string, next: string): string {
  const cleanNext = next.trim();
  if (!cleanNext) return target;
  if (!target) return cleanNext;
  // Rejoin hyphenated line breaks such as "read-\ning" -> "reading"
  if (/[A-Za-z]-$/.test(target) && /^[a-z]/.test(cleanNext)) {
    return target.slice(0, -1) + cleanNext;
  }
  return `${target} ${cleanNext}`;
}

export function reconstructParagraphsFromItems(items: PdfTextItem[]): string[] {
  const lines: Array<{ text: string; y: number; height: number }> = [];
  let currentLine = '';
  let currentY: number | null = null;
  let currentHeight = 12;

  const flushLine = () => {
    const trimmed = currentLine.replace(/\s+/g, ' ').trim();
    if (trimmed) {
      lines.push({ text: trimmed, y: currentY ?? 0, height: currentHeight });
    }
    currentLine = '';
  };

  for (const item of items) {
    const raw = typeof item.str === 'string' ? item.str : '';
    const y: number = Array.isArray(item.transform) ? Number(item.transform[5]) : (currentY ?? 0);
    const h =
      typeof item.height === 'number' && item.height > 0
        ? item.height
        : Array.isArray(item.transform)
          ? Math.abs(Number(item.transform[3])) || Math.abs(Number(item.transform[0])) || 12
          : 12;

    if (currentY !== null && Math.abs(y - currentY) > Math.max(4, Math.min(h, currentHeight) * 0.45)) {
      flushLine();
      currentY = y;
      currentHeight = h;
    } else if (currentY === null) {
      currentY = y;
      currentHeight = h;
    }

    if (raw) {
      if (currentLine && !/\s$/.test(currentLine) && !/^\s/.test(raw) && !/^[,.;:!?)\]]/.test(raw)) {
        // Keep tight glyph fragments together, otherwise separate with a space when needed
        currentLine += raw.length <= 2 ? raw : ` ${raw}`;
      } else {
        currentLine += raw;
      }
    }

    if (item.hasEOL) {
      flushLine();
      currentY = null;
    }
  }
  flushLine();

  if (lines.length === 0) return [];

  // Estimate typical line spacing to detect real paragraph breaks
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const diff = Math.abs(lines[i - 1].y - lines[i].y);
    if (diff > 2 && diff < 60) gaps.push(diff);
  }
  gaps.sort((a, b) => a - b);
  const typicalGap = gaps.length > 0 ? gaps[Math.floor((gaps.length - 1) * 0.25)] : 15;
  const paragraphThreshold = Math.max(typicalGap * 1.4, 18);

  const paragraphs: string[] = [];
  let buffer = lines[0].text;
  for (let i = 1; i < lines.length; i += 1) {
    const prev = lines[i - 1];
    const curr = lines[i];
    const gap = Math.abs(prev.y - curr.y);
    const heightShift = Math.abs(prev.height - curr.height) > Math.max(2.5, typicalGap * 0.2);
    const startsBullet = /^[•\-–—*]\s+/.test(curr.text) || /^\d{1,2}[.)]\s+/.test(curr.text);
    const looksLikeHeading =
      prev.text.length < 75 &&
      !/[.!?,;:]$/.test(prev.text) &&
      (heightShift || gap > typicalGap * 1.2);

    if (gap > paragraphThreshold || startsBullet || heightShift || looksLikeHeading) {
      if (buffer.trim()) paragraphs.push(buffer.trim());
      buffer = curr.text;
    } else {
      buffer = appendWrappedText(buffer, curr.text);
    }
  }
  if (buffer.trim()) paragraphs.push(buffer.trim());

  return paragraphs.filter((p) => p.length > 0);
}

export async function extractTextFromPdfFile(
  file: File,
  onProgress?: (page: number, total: number) => void
): Promise<ExtractedPdfResult> {
  const pdfjs = await loadPdfJs();
  const data = await file.arrayBuffer();

  let doc: Awaited<ReturnType<PdfJsModule['getDocument']>['promise']>;
  try {
    doc = await pdfjs.getDocument({ data }).promise;
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'PasswordException') {
      throw new Error('This PDF is password-protected and cannot be read directly.');
    }
    throw new Error('Could not open this PDF file. Please check that it is a valid PDF.');
  }

  try {
    const meta = await doc.getMetadata().catch(() => ({ info: undefined }));
    const metaTitle =
      meta?.info && typeof meta.info.Title === 'string' && meta.info.Title.trim()
        ? meta.info.Title.trim()
        : '';
    const fallbackTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();

    const pages: ExtractedPdfPage[] = [];
    const allParagraphs: string[] = [];

    for (let p = 1; p <= doc.numPages; p += 1) {
      onProgress?.(p, doc.numPages);
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const paragraphs = reconstructParagraphsFromItems(content.items || []);
      if (paragraphs.length > 0) {
        pages.push({ pageNumber: p, paragraphs });
        allParagraphs.push(...paragraphs);
      }
    }

    const text = allParagraphs.join('\n\n').trim();
    if (!text) {
      throw new Error(
        'No selectable text was found in this PDF. It may be a scanned image PDF without embedded text.'
      );
    }

    return {
      title: metaTitle || fallbackTitle || 'PDF Document',
      pageCount: doc.numPages,
      pages,
      text,
    };
  } finally {
    await doc.destroy().catch(() => {});
  }
}
