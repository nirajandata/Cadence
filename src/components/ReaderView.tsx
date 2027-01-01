import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Loader2,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Sun,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  HighlightColor,
  HighlightMode,
  ReaderSettings,
  SampleDocument,
  SentenceSpan,
  MesmModelId,
  VoiceInfo,
} from '../types';
import { MESM_VOICES } from '../types';
import type { PlaybackStatus } from '../hooks/useSpeechEngine';
import {
  HIGHLIGHT_THEMES,
  SPEED_PRESETS,
  countWords,
  estimateReadingSeconds,
  formatDuration,
} from '../utils/speechUtils';
import { loadPdfDocument, type LoadedPdfDocument } from '../utils/pdfDocument';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface ReaderViewProps {
  documents: SampleDocument[];
  activeDocId: string;
  customTitle: string;
  customText: string;
  loadedPdf: LoadedPdfDocument | null;
  onSelectDoc: (id: string) => void;
  onCustomChange: (title: string, text: string) => void;
  onLoadPdf: (doc: LoadedPdfDocument) => void;
  onClosePdf: () => void;
  onNotify: (message: string) => void;
  settings: ReaderSettings;
  onUpdateSettings: (partial: Partial<ReaderSettings>, restartSpeech?: boolean) => void;
  voices: VoiceInfo[];
  sentences: SentenceSpan[];
  status: PlaybackStatus;
  currentSentenceIndex: number;
  currentWordIndex: number;
  error: string | null;
  isSupported: boolean;
  isSynthesizing: boolean;
  onTogglePlayPause: () => void;
  onPlayFromSentence: (index: number) => void;
  onStop: () => void;
  onSkipPrev: () => void;
  onSkipNext: () => void;
}

const HIGHLIGHT_MODE_OPTIONS: Array<{ id: HighlightMode; label: string }> = [
  { id: 'sentence-and-word', label: 'Sentence & Word' },
  { id: 'sentence', label: 'Sentence' },
  { id: 'word', label: 'Word' },
  { id: 'underline', label: 'Underline' },
];

export function ReaderView({
  documents,
  activeDocId,
  customTitle,
  customText,
  loadedPdf,
  onSelectDoc,
  onCustomChange,
  onLoadPdf,
  onClosePdf,
  onNotify,
  settings,
  onUpdateSettings,
  voices,
  sentences,
  status,
  currentSentenceIndex,
  currentWordIndex,
  error,
  isSupported,
  isSynthesizing,
  onTogglePlayPause,
  onPlayFromSentence,
  onStop,
  onSkipPrev,
  onSkipNext,
}: ReaderViewProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [isEditingCustom, setIsEditingCustom] = useState(false);
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeSentenceRef = useRef<HTMLSpanElement | null>(null);

  const isCustomActive = activeDocId === 'custom';
  const isPdfActive = activeDocId === 'pdf' && Boolean(loadedPdf);
  const activeDoc = useMemo(() => {
    if (isPdfActive && loadedPdf) {
      return {
        id: 'pdf',
        title: loadedPdf.title,
        author: 'PDF document',
        category: loadedPdf.pageCount === 1 ? '1 page' : `${loadedPdf.pageCount} pages`,
        sourceLabel: 'PDF viewer',
        body: loadedPdf.sentences.map((s) => s.text).join(' '),
      };
    }
    if (isCustomActive) {
      return {
        id: 'custom',
        title: customTitle.trim() || 'Custom Passage',
        author: 'Your text',
        category: 'Custom',
        sourceLabel: 'Local paste',
        body: customText,
      };
    }
    return documents.find((d) => d.id === activeDocId) || documents[0];
  }, [activeDocId, customText, customTitle, documents, isCustomActive, isPdfActive, loadedPdf]);

  const totalWords = useMemo(() => countWords(activeDoc.body), [activeDoc.body]);
  const totalSeconds = useMemo(
    () => estimateReadingSeconds(totalWords, settings.rate),
    [totalWords, settings.rate]
  );

  const progressFraction = useMemo(() => {
    if (sentences.length === 0) return 0;
    if (status === 'idle' && currentSentenceIndex === 0) return 0;
    return Math.min(1, (currentSentenceIndex + 1) / sentences.length);
  }, [currentSentenceIndex, sentences.length, status]);

  const remainingSeconds = Math.max(0, totalSeconds * (1 - progressFraction));
  const theme = HIGHLIGHT_THEMES[settings.highlightColor];

  const paragraphs = useMemo(() => {
    const map = new Map<number, SentenceSpan[]>();
    sentences.forEach((s) => {
      const existing = map.get(s.paragraphIndex);
      if (existing) {
        existing.push(s);
      } else {
        map.set(s.paragraphIndex, [s]);
      }
    });
    return Array.from(map.values());
  }, [sentences]);

  useEffect(() => {
    if (status !== 'playing' || !settings.autoScroll) return;
    activeSentenceRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [currentSentenceIndex, status, settings.autoScroll]);

  const importFile = async (file: File) => {
    setPdfError(null);
    const isPdf =
      file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

    if (isPdf) {
      setIsParsingPdf(true);
      setPdfStatus('Opening PDF…');
      try {
        const result = await loadPdfDocument(file, (page, total) => {
          setPdfStatus(`Indexing page ${page} of ${total}…`);
        });
        const pageLabel = result.pageCount === 1 ? '1 page' : `${result.pageCount} pages`;
        onLoadPdf(result);
        setIsEditingCustom(false);
        onNotify(`Opened PDF (${pageLabel})`);
      } catch (err) {
        setPdfError(
          err instanceof Error ? err.message : 'Could not open this PDF file.'
        );
      } finally {
        setIsParsingPdf(false);
        setPdfStatus(null);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        onCustomChange(file.name.replace(/\.(txt|md)$/i, ''), content.trim());
        onSelectDoc('custom');
        setIsEditingCustom(false);
      }
    };
    reader.readAsText(file);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    void importFile(file);
    event.target.value = '';
  };

  const handleDragOver = (event: React.DragEvent) => {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent) => {
    if (event.currentTarget === event.target) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void importFile(file);
    }
  };

  const formattedRate = `${settings.rate.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}×`;
  const isMesm = settings.engineMode === 'mesm';

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-slate-950 dark:text-white leading-tight [text-wrap:balance]">
            Natural Read Aloud for Chrome
          </h1>
          <p className="mt-1.5 text-[15px] text-slate-600 dark:text-slate-400 max-w-2xl">
            Ultra-fast mesm-tts WebAssembly (Heart v5.9, under 1.1 MB, runs offline in your browser and Chrome extension) plus built-in Browser voices—completely free.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({ darkMode: !settings.darkMode })}
          aria-label={settings.darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          {settings.darkMode ? (
            <>
              <Sun className="w-3.5 h-3.5" />
              <span>Light theme</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" />
              <span>Dark theme</span>
            </>
          )}
        </button>
      </div>

      {/* Main Docked Read Aloud Transport Bar */}
      <section
        aria-label="Playback controls"
        className="sticky top-[72px] z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden"
      >
        <div className="px-4 py-3 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSkipPrev}
              disabled={sentences.length === 0 || currentSentenceIndex === 0}
              aria-label="Previous sentence"
              title="Previous sentence (Left arrow)"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlayPause}
              disabled={sentences.length === 0}
              aria-label={status === 'playing' ? 'Pause reading' : 'Start reading aloud'}
              title={status === 'playing' ? 'Pause (Space)' : 'Play (Space)'}
              className="h-10 px-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSynthesizing && isMesm ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading…</span>
                </>
              ) : status === 'playing' ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{status === 'paused' ? 'Resume' : 'Read aloud'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onSkipNext}
              disabled={sentences.length === 0 || currentSentenceIndex >= sentences.length - 1}
              aria-label="Next sentence"
              title="Next sentence (Right arrow)"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onStop}
              disabled={status === 'idle' && currentSentenceIndex === 0}
              aria-label="Stop reading"
              title="Stop (Esc)"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>

          <div className="flex-1 min-w-[140px] flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-[width] duration-200"
                style={{ width: `${Math.round(progressFraction * 100)}%` }}
              />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {sentences.length > 0
                ? `${currentSentenceIndex + 1}/${sentences.length} · ${formatDuration(remainingSeconds)}`
                : '0/0'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            {/* Engine Switch */}
            <div className="inline-flex items-center h-9 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => onUpdateSettings({ engineMode: 'mesm' }, true)}
                className={`h-full px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isMesm
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                mesm-tts
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ engineMode: 'browser' }, true)}
                className={`h-full px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isMesm
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Browser
              </button>
            </div>

            <label className="sr-only" htmlFor="quick-voice-select">
              Select reading voice
            </label>
            <div className="relative flex items-center">
              <Volume2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              {isMesm ? (
                <select
                  id="quick-voice-select"
                  value={settings.mesmModel}
                  onChange={(e) =>
                    onUpdateSettings({ mesmModel: e.target.value as MesmModelId }, true)
                  }
                  className="h-9 pl-8 pr-6 max-w-[190px] truncate text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {MESM_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.sizeLabel})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  id="quick-voice-select"
                  value={settings.voiceURI}
                  onChange={(e) => onUpdateSettings({ voiceURI: e.target.value }, true)}
                  className="h-9 pl-8 pr-6 max-w-[190px] truncate text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {voices.length === 0 ? (
                    <option value="">System default</option>
                  ) : (
                    voices.map((v) => (
                      <option key={v.voice.voiceURI} value={v.voice.voiceURI}>
                        {v.cleanName}
                        {v.quality !== 'standard' ? ` (${v.qualityLabel})` : ''}
                      </option>
                    ))
                  )}
                </select>
              )}
            </div>

            <div className="inline-flex items-center h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden">
              <button
                type="button"
                aria-label="Decrease reading speed"
                onClick={() =>
                  onUpdateSettings(
                    { rate: Math.max(0.5, Number((settings.rate - 0.1).toFixed(2))) },
                    true
                  )
                }
                className="w-8 h-full text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                −
              </button>
              <span className="px-2 min-w-[46px] text-center text-xs font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {formattedRate}
              </span>
              <button
                type="button"
                aria-label="Increase reading speed"
                onClick={() =>
                  onUpdateSettings(
                    { rate: Math.min(3, Number((settings.rate + 0.1).toFixed(2))) },
                    true
                  )
                }
                className="w-8 h-full text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-expanded={showSettings}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showSettings
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Options</span>
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="px-5 py-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <label htmlFor="fine-speed-slider">Reading speed</label>
                <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {formattedRate} · ~{Math.round(155 * settings.rate)} WPM
                </span>
              </div>
              <input
                id="fine-speed-slider"
                type="range"
                min={0.5}
                max={3}
                step={0.05}
                value={settings.rate}
                onChange={(e) =>
                  onUpdateSettings({ rate: Number(e.target.value) }, true)
                }
                className="w-full cadence-range"
              />
              <div className="flex flex-wrap gap-1.5">
                {SPEED_PRESETS.map((preset) => {
                  const isActive = Math.abs(settings.rate - preset) < 0.01;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateSettings({ rate: preset }, true)}
                      className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {preset}×
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                  <label htmlFor="pitch-slider">Browser voice pitch</label>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {settings.pitch.toFixed(2)}
                  </span>
                </div>
                <input
                  id="pitch-slider"
                  type="range"
                  min={0.7}
                  max={1.3}
                  step={0.02}
                  value={settings.pitch}
                  onChange={(e) =>
                    onUpdateSettings({ pitch: Number(e.target.value) }, !isMesm)
                  }
                  className="w-full cadence-range"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                  <label htmlFor="pause-slider">Pause between sentences</label>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {settings.pauseBetweenSentencesMs} ms
                  </span>
                </div>
                <input
                  id="pause-slider"
                  type="range"
                  min={0}
                  max={600}
                  step={20}
                  value={settings.pauseBetweenSentencesMs}
                  onChange={(e) =>
                    onUpdateSettings({ pauseBetweenSentencesMs: Number(e.target.value) })
                  }
                  className="w-full cadence-range"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.smoothText}
                  onChange={(e) => onUpdateSettings({ smoothText: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Smooth abbreviations & symbols</span>
              </label>
            </div>

            <div className="space-y-3.5">
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200 mb-2">
                  Highlight style & color
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {HIGHLIGHT_MODE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ highlightMode: opt.id })}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        settings.highlightMode === opt.id
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  {(Object.keys(HIGHLIGHT_THEMES) as HighlightColor[]).map((colorKey) => {
                    const isSelected = settings.highlightColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => onUpdateSettings({ highlightColor: colorKey })}
                        aria-label={`Highlight color ${HIGHLIGHT_THEMES[colorKey].label}`}
                        title={HIGHLIGHT_THEMES[colorKey].label}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          isSelected
                            ? 'ring-2 ring-offset-2 ring-blue-600 dark:ring-offset-slate-900 scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: HIGHLIGHT_THEMES[colorKey].swatchHex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ readerFont: 'serif' })}
                    className={`px-2.5 py-1 text-xs font-serif font-medium rounded-md cursor-pointer ${
                      settings.readerFont === 'serif'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Serif
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ readerFont: 'sans' })}
                    className={`px-2.5 py-1 text-xs font-sans font-medium rounded-md cursor-pointer ${
                      settings.readerFont === 'sans'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Sans
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoScroll}
                    onChange={(e) => onUpdateSettings({ autoScroll: e.target.checked })}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Auto-scroll</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="mt-4 px-4 py-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
          {error}
        </div>
      )}

      {pdfError && (
        <div className="mt-4 px-4 py-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
          {pdfError}
        </div>
      )}

      {!isSupported && !isMesm && (
        <div className="mt-4 px-4 py-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
          Browser speech synthesis is unavailable here. Switch to mesm-tts for instant local playback.
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8 items-start">
        <aside aria-label="Reading library" className="space-y-5">
          <div>
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              Library
            </h2>
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border-y border-slate-200/80 dark:border-slate-800">
              {documents.map((doc) => {
                const isSelected = activeDocId === doc.id;
                const mins = Math.max(
                  1,
                  Math.round(estimateReadingSeconds(countWords(doc.body), settings.rate) / 60)
                );
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      onSelectDoc(doc.id);
                      setIsEditingCustom(false);
                    }}
                    className={`w-full text-left py-3 px-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/90 dark:bg-blue-950/50'
                        : 'hover:bg-slate-100/80 dark:hover:bg-slate-900/70'
                    }`}
                  >
                    <div
                      className={`text-sm font-medium leading-snug ${
                        isSelected
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {doc.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <span>{doc.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{mins} min</span>
                    </div>
                  </button>
                );
              })}

              {loadedPdf && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectDoc('pdf');
                    setIsEditingCustom(false);
                  }}
                  className={`w-full text-left py-3 px-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
                    isPdfActive
                      ? 'bg-blue-50/90 dark:bg-blue-950/50'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <div
                    className={`text-sm font-medium leading-snug truncate ${
                      isPdfActive
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {loadedPdf.title}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    PDF viewer · {loadedPdf.pageCount === 1 ? '1 page' : `${loadedPdf.pageCount} pages`}
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onSelectDoc('custom');
                  setIsEditingCustom(true);
                }}
                className={`w-full text-left py-3 px-2.5 -mx-2.5 rounded-lg transition-colors cursor-pointer ${
                  isCustomActive
                    ? 'bg-blue-50/90 dark:bg-blue-950/50'
                    : 'hover:bg-slate-100/80 dark:hover:bg-slate-900/70'
                }`}
              >
                <div
                  className={`inline-flex items-center gap-2 text-sm font-medium ${
                    isCustomActive
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Paste your own text</span>
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Test articles, notes, or drafts
                </div>
              </button>
            </div>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsingPdf}
              className="w-full h-10 inline-flex items-center justify-center gap-2 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900 hover:border-slate-400 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isParsingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="truncate">{pdfStatus || 'Reading PDF…'}</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import PDF, .txt, or .md</span>
                </>
              )}
            </button>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
              Or drop a PDF directly onto the reader
            </p>
          </div>

          <div className="pt-2 text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              Shortcuts
            </div>
            <div className="flex justify-between">
              <span>Play / Pause</span>
              <kbd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">Space</kbd>
            </div>
            <div className="flex justify-between">
              <span>Prev / Next sentence</span>
              <kbd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">← / →</kbd>
            </div>
            <div className="flex justify-between">
              <span>Adjust speed</span>
              <kbd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">↑ / ↓</kbd>
            </div>
            <div className="flex justify-between">
              <span>Stop</span>
              <kbd className="font-mono text-[11px] text-slate-700 dark:text-slate-300">Esc</kbd>
            </div>
          </div>
        </aside>

        <article
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`bg-white dark:bg-slate-900 border rounded-xl transition-colors ${
            isPdfActive ? 'px-4 sm:px-6 py-5 bg-slate-100/70 dark:bg-slate-950/60' : 'px-6 sm:px-12 py-10'
          } ${
            isDraggingFile
              ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {isPdfActive && loadedPdf ? (
            <PdfCanvasViewer
              doc={loadedPdf}
              status={status}
              currentSentenceIndex={currentSentenceIndex}
              currentWordIndex={currentWordIndex}
              highlightMode={settings.highlightMode}
              highlightColor={settings.highlightColor}
              autoScroll={settings.autoScroll}
              onPlayFromSentence={onPlayFromSentence}
              onClose={onClosePdf}
            />
          ) : isCustomActive && isEditingCustom ? (
            <div className="max-w-[68ch] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Paste or write text to listen
                </h2>
                <button
                  type="button"
                  onClick={() => setIsEditingCustom(false)}
                  disabled={!customText.trim()}
                  className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-lg cursor-pointer"
                >
                  Open in reader
                </button>
              </div>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => onCustomChange(e.target.value, customText)}
                placeholder="Title (optional)"
                className="w-full px-3.5 py-2.5 text-base font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <textarea
                rows={11}
                value={customText}
                onChange={(e) => onCustomChange(customTitle, e.target.value)}
                placeholder="Paste an article, essay, email, or study notes here..."
                className="w-full px-3.5 py-3 text-[15px] leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 resize-y"
              />
            </div>
          ) : (
            <div className="max-w-[68ch]">
              <header className="pb-6 mb-7 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                    <span>{activeDoc.author}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDoc.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{totalWords} words</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatDuration(totalSeconds)} at {formattedRate}
                    </span>
                  </div>

                  {isCustomActive && (
                    <button
                      type="button"
                      onClick={() => setIsEditingCustom(true)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Edit text
                    </button>
                  )}
                </div>

                <h2
                  className={`mt-2.5 text-2xl sm:text-[2rem] font-semibold tracking-tight text-slate-950 dark:text-white leading-tight [text-wrap:balance] ${
                    settings.readerFont === 'serif' ? 'font-serif' : 'font-sans'
                  }`}
                >
                  {activeDoc.title}
                </h2>
                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                  Click any sentence to start reading from that point.
                </p>
              </header>

              <div
                className={`space-y-6 text-slate-800 dark:text-slate-200 leading-[1.78] ${
                  settings.readerFont === 'serif' ? 'font-serif' : 'font-sans'
                }`}
                style={{ fontSize: `${settings.fontSize}px` }}
              >
                {paragraphs.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No text loaded yet. Choose an article from the library or paste your own text.
                  </p>
                ) : (
                  paragraphs.map((para, pIdx) => (
                    <p key={pIdx}>
                      {para.map((sentence) => {
                        const isActiveSentence =
                          status !== 'idle' && sentence.index === currentSentenceIndex;
                        const isSelectedIdle =
                          status === 'idle' &&
                          currentSentenceIndex > 0 &&
                          sentence.index === currentSentenceIndex;

                        const showSentenceBg =
                          (isActiveSentence || isSelectedIdle) &&
                          (settings.highlightMode === 'sentence-and-word' ||
                            settings.highlightMode === 'sentence');

                        const showUnderline =
                          (isActiveSentence || isSelectedIdle) &&
                          settings.highlightMode === 'underline';

                        return (
                          <span
                            key={sentence.index}
                            ref={isActiveSentence ? activeSentenceRef : null}
                            onClick={() => onPlayFromSentence(sentence.index)}
                            className={`rounded-[4px] px-0.5 py-0.5 mr-1 cursor-pointer transition-colors duration-150 ${
                              showSentenceBg ? theme.sentenceClass : ''
                            } ${
                              showUnderline
                                ? `underline underline-offset-4 decoration-2 ${theme.underlineClass}`
                                : ''
                            } hover:bg-slate-100 dark:hover:bg-slate-800/70`}
                          >
                            {sentence.words.map((w, wIdx) => {
                              const isActiveWord =
                                isActiveSentence &&
                                wIdx === currentWordIndex &&
                                (settings.highlightMode === 'sentence-and-word' ||
                                  settings.highlightMode === 'word');

                              return (
                                <span
                                  key={`${sentence.index}-${wIdx}`}
                                  className={
                                    isActiveWord
                                      ? `rounded-[3px] px-[2px] -mx-[2px] ${theme.wordClass}`
                                      : undefined
                                  }
                                >
                                  {w.word}
                                  {wIdx < sentence.words.length - 1 ? ' ' : ''}
                                </span>
                              );
                            })}
                          </span>
                        );
                      })}
                    </p>
                  ))
                )}
              </div>

              <div className="mt-10 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Reading comfort</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ fontSize: Math.max(15, settings.fontSize - 1) })
                    }
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    A−
                  </button>
                  <span className="font-mono tabular-nums w-10 text-center">
                    {settings.fontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ fontSize: Math.min(24, settings.fontSize + 1) })
                    }
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
