import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import type { HighlightColor, HighlightMode } from '../types';
import type { PlaybackStatus } from '../hooks/useSpeechEngine';
import type { LoadedPdfDocument, PdfPageLayout, PdfRenderTask, PdfSentenceBox } from '../utils/pdfDocument';

interface PdfCanvasViewerProps {
  doc: LoadedPdfDocument;
  status: PlaybackStatus;
  currentSentenceIndex: number;
  currentWordIndex: number;
  highlightMode: HighlightMode;
  highlightColor: HighlightColor;
  autoScroll: boolean;
  onPlayFromSentence: (index: number) => void;
  onClose: () => void;
}

const COLOR_STYLES: Record<
  HighlightColor,
  { sentenceBg: string; wordBg: string; underline: string }
> = {
  amber: {
    sentenceBg: 'rgba(250, 204, 21, 0.28)',
    wordBg: 'rgba(245, 158, 11, 0.56)',
    underline: '#f59e0b',
  },
  blue: {
    sentenceBg: 'rgba(59, 130, 246, 0.26)',
    wordBg: 'rgba(37, 99, 235, 0.52)',
    underline: '#3b82f6',
  },
  mint: {
    sentenceBg: 'rgba(16, 185, 129, 0.24)',
    wordBg: 'rgba(5, 150, 105, 0.48)',
    underline: '#10b981',
  },
  lavender: {
    sentenceBg: 'rgba(139, 92, 246, 0.26)',
    wordBg: 'rgba(124, 58, 237, 0.52)',
    underline: '#8b5cf6',
  },
};

function hitTestSentence(
  sentences: PdfSentenceBox[],
  nx: number,
  ny: number
): PdfSentenceBox | null {
  for (const s of sentences) {
    for (const r of s.lineRects) {
      if (nx >= r.x - 0.01 && nx <= r.x + r.w + 0.01 && ny >= r.y - 0.008 && ny <= r.y + r.h + 0.008) {
        return s;
      }
    }
  }
  let best: PdfSentenceBox | null = null;
  let bestDist = 0.032;
  for (const s of sentences) {
    for (const r of s.lineRects) {
      const cy = r.y + r.h / 2;
      const dist = Math.abs(ny - cy);
      if (dist < bestDist && nx >= r.x - 0.06 && nx <= r.x + r.w + 0.06) {
        bestDist = dist;
        best = s;
      }
    }
  }
  return best;
}

interface PdfPageCanvasProps {
  doc: LoadedPdfDocument;
  layout: PdfPageLayout;
  scale: number;
  pageSentences: PdfSentenceBox[];
  activeSentence: PdfSentenceBox | null;
  activeWordIndex: number;
  highlightMode: HighlightMode;
  highlightColor: HighlightColor;
  autoScroll: boolean;
  onPlayFromSentence: (index: number) => void;
}

function PdfPageCanvas({
  doc,
  layout,
  scale,
  pageSentences,
  activeSentence,
  activeWordIndex,
  highlightMode,
  highlightColor,
  autoScroll,
  onPlayFromSentence,
}: PdfPageCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeAnchorRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<PdfRenderTask | null>(null);
  const [shouldRender, setShouldRender] = useState(layout.pageNumber <= 2);
  const [hoveredSentence, setHoveredSentence] = useState<PdfSentenceBox | null>(null);

  const width = Math.round(layout.width * scale);
  const height = Math.round(layout.height * scale);

  useEffect(() => {
    if (activeSentence) setShouldRender(true);
  }, [activeSentence]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || shouldRender) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldRender]);

  useEffect(() => {
    if (!shouldRender || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        renderTaskRef.current?.cancel();
      } catch {
        // ignore previous cancel
      }
      const page = await doc.proxy.getPage(layout.pageNumber);
      if (cancelled || !canvasRef.current) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      const task = page.render({
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      renderTaskRef.current = task;
      try {
        await task.promise;
      } catch {
        // Cancelled on zoom change or unmount
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      try {
        renderTaskRef.current?.cancel();
      } catch {
        // ignore
      }
    };
  }, [doc, layout.pageNumber, scale, shouldRender]);

  useEffect(() => {
    if (!activeSentence || !autoScroll || !activeAnchorRef.current) return;
    activeAnchorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeSentence, autoScroll]);

  const palette = COLOR_STYLES[highlightColor];
  const showSentence =
    highlightMode === 'sentence-and-word' ||
    highlightMode === 'sentence' ||
    highlightMode === 'underline';
  const showWord = highlightMode === 'sentence-and-word' || highlightMode === 'word';
  const activeWord =
    showWord && activeSentence && activeWordIndex >= 0
      ? activeSentence.words[activeWordIndex]
      : undefined;

  const getNormalizedCoords = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: (e.clientX - rect.left) / Math.max(1, rect.width),
      ny: (e.clientY - rect.top) / Math.max(1, rect.height),
    };
  };

  return (
    <div id={`web-pdf-page-${layout.pageNumber}`} className="flex flex-col items-center gap-1.5">
      <div
        ref={wrapRef}
        onMouseMove={(e) => {
          const { nx, ny } = getNormalizedCoords(e);
          const hit = hitTestSentence(pageSentences, nx, ny);
          setHoveredSentence((prev) => (prev?.index === hit?.index ? prev : hit));
        }}
        onMouseLeave={() => setHoveredSentence(null)}
        onClick={(e) => {
          const { nx, ny } = getNormalizedCoords(e);
          const hit = hitTestSentence(pageSentences, nx, ny);
          if (hit) onPlayFromSentence(hit.index);
        }}
        style={{ width, height }}
        className={`relative bg-white rounded-md shadow-xl ring-1 ring-black/10 overflow-hidden select-none ${
          hoveredSentence ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Subtle hover preview showing which sentence click-to-read will jump to */}
        {hoveredSentence && hoveredSentence.index !== activeSentence?.index && (
          <div className="absolute inset-0 pointer-events-none">
            {hoveredSentence.lineRects.map((r, i) => (
              <div
                key={`hov-${i}`}
                style={{
                  left: `${r.x * 100}%`,
                  top: `${r.y * 100}%`,
                  width: `${r.w * 100}%`,
                  height: `${r.h * 100}%`,
                  backgroundColor: 'rgba(59, 130, 246, 0.11)',
                  outline: '1px dashed rgba(59, 130, 246, 0.45)',
                }}
                className="absolute rounded-[2px]"
              />
            ))}
          </div>
        )}

        {/* Active sentence + word highlights drawn straight over the real PDF page */}
        {activeSentence && (
          <div className="absolute inset-0 pointer-events-none">
            {showSentence &&
              activeSentence.lineRects.map((r, i) => (
                <div
                  key={`sent-${activeSentence.index}-${i}`}
                  ref={i === 0 ? activeAnchorRef : undefined}
                  style={
                    highlightMode === 'underline'
                      ? {
                          left: `${r.x * 100}%`,
                          top: `${r.y * 100}%`,
                          width: `${r.w * 100}%`,
                          height: `${r.h * 100}%`,
                          borderBottom: `2.5px solid ${palette.underline}`,
                        }
                      : {
                          left: `${r.x * 100}%`,
                          top: `${r.y * 100}%`,
                          width: `${r.w * 100}%`,
                          height: `${r.h * 100}%`,
                          backgroundColor: palette.sentenceBg,
                          mixBlendMode: 'multiply',
                        }
                  }
                  className="absolute rounded-[2px]"
                />
              ))}

            {activeWord && (
              <div
                ref={!showSentence ? activeAnchorRef : undefined}
                style={{
                  left: `${Math.max(0, activeWord.rect.x - 0.0015) * 100}%`,
                  top: `${Math.max(0, activeWord.rect.y - 0.001) * 100}%`,
                  width: `${Math.min(1, activeWord.rect.w + 0.003) * 100}%`,
                  height: `${Math.min(1, activeWord.rect.h + 0.002) * 100}%`,
                  backgroundColor: palette.wordBg,
                  mixBlendMode: 'multiply',
                }}
                className="absolute rounded-[2px]"
              />
            )}
          </div>
        )}
      </div>
      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
        Page {layout.pageNumber} of {doc.pageCount}
      </span>
    </div>
  );
}

export function PdfCanvasViewer({
  doc,
  status,
  currentSentenceIndex,
  currentWordIndex,
  highlightMode,
  highlightColor,
  autoScroll,
  onPlayFromSentence,
  onClose,
}: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [fitScale, setFitScale] = useState<number>(1.1);

  useEffect(() => {
    const updateFit = () => {
      const containerW = containerRef.current?.clientWidth || 780;
      const firstW = doc.pages[0]?.width || 612;
      const ideal = Math.max(0.65, Math.min(1.6, (containerW - 32) / firstW));
      setFitScale(ideal);
    };
    updateFit();
    window.addEventListener('resize', updateFit);
    return () => window.removeEventListener('resize', updateFit);
  }, [doc]);

  const byPage = useMemo(() => {
    const map = new Map<number, PdfSentenceBox[]>();
    for (const s of doc.sentences) {
      const arr = map.get(s.pageNumber);
      if (arr) arr.push(s);
      else map.set(s.pageNumber, [s]);
    }
    return map;
  }, [doc.sentences]);

  const activeSentence =
    status !== 'idle' || currentSentenceIndex > 0
      ? doc.sentences[currentSentenceIndex] || null
      : null;

  const scale = fitScale * zoom;

  return (
    <div ref={containerRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {doc.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {doc.pageCount === 1 ? '1 page' : `${doc.pageCount} pages`} · Click directly on the PDF to read from that line
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {doc.pageCount > 1 && (
            <select
              aria-label="Jump to page"
              value={activeSentence?.pageNumber || 1}
              onChange={(e) => {
                const target = document.getElementById(`web-pdf-page-${e.target.value}`);
                target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="h-8 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            >
              {doc.pages.map((p) => (
                <option key={p.pageNumber} value={p.pageNumber}>
                  Page {p.pageNumber}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex items-center h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              className="w-7 h-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-l-lg cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))}
              className="w-7 h-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-r-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF"
            title="Close PDF"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="space-y-6 py-2 overflow-x-auto">
        {doc.pages.map((layout) => (
          <PdfPageCanvas
            key={layout.pageNumber}
            doc={doc}
            layout={layout}
            scale={scale}
            pageSentences={byPage.get(layout.pageNumber) || []}
            activeSentence={
              activeSentence && activeSentence.pageNumber === layout.pageNumber
                ? activeSentence
                : null
            }
            activeWordIndex={currentWordIndex}
            highlightMode={highlightMode}
            highlightColor={highlightColor}
            autoScroll={autoScroll}
            onPlayFromSentence={onPlayFromSentence}
          />
        ))}
      </div>
    </div>
  );
}
