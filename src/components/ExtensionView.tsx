import { useMemo, useState } from 'react';
import { Check, Copy, Download, Play, Pause, SkipBack, SkipForward, X } from 'lucide-react';
import type { HighlightColor, ReaderSettings, VoiceInfo } from '../types';
import { buildExtensionFiles } from '../utils/extensionGenerator';
import { HIGHLIGHT_THEMES } from '../utils/speechUtils';

interface ExtensionViewProps {
  settings: ReaderSettings;
  voices: VoiceInfo[];
  onUpdateSettings: (partial: Partial<ReaderSettings>, restartSpeech?: boolean) => void;
  onPreviewVoice: (voiceURI: string) => void;
  onDownload: () => void;
  isDownloading: boolean;
  onJumpToReaderAndPlay: () => void;
}

export function ExtensionView({
  settings,
  voices,
  onUpdateSettings,
  onPreviewVoice,
  onDownload,
  isDownloading,
  onJumpToReaderAndPlay,
}: ExtensionViewProps) {
  const files = useMemo(() => buildExtensionFiles(settings), [settings]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [mockPlaying, setMockPlaying] = useState<boolean>(true);

  const selectedFile = files.find((f) => f.path === selectedPath) || files[0];
  const formattedRate = `${settings.rate.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}×`;
  const activeVoiceName =
    voices.find((v) => v.voice.voiceURI === settings.voiceURI)?.cleanName ||
    voices[0]?.cleanName ||
    'System Voice';

  const handleCopy = async (content: string, path: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath((prev) => (prev === path ? null : prev)), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
            Chrome Extension Package
          </h1>
          <p className="mt-1.5 text-[15px] text-slate-600 dark:text-slate-400 max-w-2xl">
            Customize your default speed, pitch, voice, and highlight color below. Your exact choices are bundled directly into the Manifest V3 ZIP download.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownload}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{isDownloading ? 'Packaging ZIP…' : 'Download .zip'}</span>
        </button>
      </div>

      {/* Live Preview Row: Toolbar Popup + Injected Webpage Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-8 items-stretch">
        {/* Interactive Extension Popup Mockup */}
        <section className="bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
            Toolbar popup preview
          </div>

          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Cadence
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Free Read Aloud
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onJumpToReaderAndPlay}
                className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Read full page
              </button>
              <button
                type="button"
                onClick={onJumpToReaderAndPlay}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-semibold cursor-pointer"
              >
                Read selection
              </button>
            </div>

            <div>
              <label
                htmlFor="popup-preview-voice"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Default voice
              </label>
              <select
                id="popup-preview-voice"
                value={settings.voiceURI}
                onChange={(e) => onUpdateSettings({ voiceURI: e.target.value }, true)}
                className="w-full h-8 px-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {voices.length === 0 ? (
                  <option value="">System default</option>
                ) : (
                  voices.map((v) => (
                    <option key={v.voice.voiceURI} value={v.voice.voiceURI}>
                      {v.cleanName}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <label
                  htmlFor="popup-preview-rate"
                  className="font-medium text-slate-600 dark:text-slate-400"
                >
                  Reading speed
                </label>
                <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                  {formattedRate}
                </span>
              </div>
              <input
                id="popup-preview-rate"
                type="range"
                min={0.5}
                max={3}
                step={0.05}
                value={settings.rate}
                onChange={(e) => onUpdateSettings({ rate: Number(e.target.value) })}
                className="w-full cadence-range"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <label
                  htmlFor="popup-preview-pitch"
                  className="font-medium text-slate-600 dark:text-slate-400"
                >
                  Pitch
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {settings.pitch.toFixed(2)}
                </span>
              </div>
              <input
                id="popup-preview-pitch"
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={settings.pitch}
                onChange={(e) => onUpdateSettings({ pitch: Number(e.target.value) })}
                className="w-full cadence-range"
              />
            </div>

            <div>
              <label
                htmlFor="popup-preview-color"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Highlight color
              </label>
              <select
                id="popup-preview-color"
                value={settings.highlightColor}
                onChange={(e) =>
                  onUpdateSettings({ highlightColor: e.target.value as HighlightColor })
                }
                className="w-full h-8 px-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(HIGHLIGHT_THEMES) as HighlightColor[]).map((c) => (
                  <option key={c} value={c}>
                    {HIGHLIGHT_THEMES[c].label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-0.5 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoScroll}
                onChange={(e) => onUpdateSettings({ autoScroll: e.target.checked })}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Auto-scroll while reading</span>
            </label>

            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Shortcut: Alt+Shift+R</span>
              <button
                type="button"
                onClick={() => {
                  const target = settings.voiceURI || voices[0]?.voice.voiceURI;
                  if (target) onPreviewVoice(target);
                }}
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
              >
                Test voice
              </button>
            </div>
          </div>
        </section>

        {/* Simulated Webpage with Floating Read Aloud Bar */}
        <section className="bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
            Injected webpage bar preview
          </div>

          <div className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
            {/* Minimal browser address strip */}
            <div className="h-9 px-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="px-3 py-1 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono truncate max-w-[260px]">
                example.com/articles/calm-reading
              </div>
            </div>

            {/* Simulated article surface with floating Cadence bar */}
            <div className="relative flex-1 p-6 sm:p-8 space-y-6">
              <div className="mx-auto max-w-fit flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg">
                <button
                  type="button"
                  aria-label="Preview previous"
                  onClick={() => setMockPlaying(true)}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMockPlaying((p) => !p)}
                  className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md bg-blue-600 text-white text-xs font-medium cursor-pointer"
                >
                  {mockPlaying ? (
                    <>
                      <Pause className="w-3 h-3 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Preview next"
                  onClick={() => setMockPlaying(true)}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {formattedRate}
                </span>
                <span className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                  {activeVoiceName}
                </span>
                <span className="px-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  2/8
                </span>
                <span className="w-6 h-6 inline-flex items-center justify-center text-slate-400">
                  <X className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="max-w-[54ch] mx-auto space-y-3 font-serif text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Reading on the open web without visual fatigue
                </h3>
                <p>
                  When Cadence starts on a news article, essay, or documentation page, it strips away sidebars and navigation menus automatically.
                </p>
                <p>
                  <span
                    className={`rounded px-1 py-0.5 text-slate-900 dark:text-slate-100 ${HIGHLIGHT_THEMES[settings.highlightColor].sentenceClass}`}
                  >
                    The active paragraph is softly highlighted and kept centered in view as you adjust playback speed on the fly.
                  </span>
                </p>
                <p>
                  You can right-click any highlighted sentence on the page and choose “Read selected text aloud” to start right there.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Full Source Code Inspector for Transparency */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Included Source Files
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Zero trackers · Zero external servers · Manifest V3
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* File list */}
          <div className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
            {files.map((file) => {
              const active = file.path === selectedFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-50/80 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="font-mono text-xs font-medium">{file.path}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {file.description}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Code view */}
          <div className="flex flex-col min-w-0">
            <div className="h-11 px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between gap-4">
              <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                {selectedFile.path}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(selectedFile.content, selectedFile.path)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
              >
                {copiedPath === selectedFile.path ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy file</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-[12px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 overflow-auto max-h-[420px] bg-white dark:bg-slate-950">
              <code>{selectedFile.content}</code>
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
