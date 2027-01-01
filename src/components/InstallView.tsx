import { Download } from 'lucide-react';

interface InstallViewProps {
  onDownload: () => void;
  isDownloading: boolean;
}

const STEPS = [
  {
    number: '01',
    title: 'Download and unzip the package',
    detail:
      'Click Download Extension above to save cadence-read-aloud-extension.zip. Extract it into a permanent folder (for example, Documents/cadence-extension) so Chrome can load it each launch.',
  },
  {
    number: '02',
    title: 'Open your browser extensions page',
    detail:
      'Visit chrome://extensions in Chrome (or edge://extensions, brave://extensions, arc://extensions). Everything runs identically across Chromium browsers.',
  },
  {
    number: '03',
    title: 'Enable Developer mode',
    detail:
      'Switch on the Developer mode toggle in the top-right corner of the extensions page to reveal the Load unpacked button.',
  },
  {
    number: '04',
    title: 'Load unpacked and pin Cadence',
    detail:
      'Click Load unpacked and pick the extracted folder that directly contains manifest.json. Pin the blue waveform icon to your toolbar, then press Alt+Shift+R on any article.',
  },
];

const SHORTCUTS = [
  { keys: 'Alt + Shift + R', action: 'Start or pause reading on any webpage (extension)' },
  { keys: 'Space', action: 'Play or pause playback inside the web reader' },
  { keys: '← / →', action: 'Jump to the previous or next sentence' },
  { keys: '↑ / ↓', action: 'Decrease or increase reading speed by 0.1×' },
  { keys: 'Esc', action: 'Stop reading and reset position' },
];

export function InstallView({ onDownload, isDownloading }: InstallViewProps) {
  return (
    <div className="max-w-[960px] mx-auto px-6 py-8 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
            Install in Under a Minute
          </h1>
          <p className="mt-1.5 text-[15px] text-slate-600 dark:text-slate-400 max-w-xl">
            No Chrome Web Store approval wait, no sign-up, and no hidden fees. Load the unpacked Manifest V3 folder directly in Chrome, Edge, Brave, or Arc.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownload}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{isDownloading ? 'Packaging…' : 'Download Extension'}</span>
        </button>
      </div>

      {/* 4 Editorial Steps */}
      <ol className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
        {STEPS.map((step) => (
          <li
            key={step.number}
            className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-1.5"
          >
            <div className="font-mono text-xs font-medium text-blue-600 dark:text-blue-400 tabular-nums">
              {step.number}
            </div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              {step.title}
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {step.detail}
            </p>
          </li>
        ))}
      </ol>

      {/* Keyboard Shortcuts */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
          Keyboard Shortcuts
        </h2>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 w-48">Shortcut</th>
                <th className="py-2.5 px-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {SHORTCUTS.map((row) => (
                <tr key={row.keys}>
                  <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.keys}
                  </td>
                  <td className="py-3 px-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {row.action}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Free & Privacy Notes */}
      <section className="border-t border-slate-200 dark:border-slate-800 pt-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
        <div>
          <h3 className="font-semibold text-slate-950 dark:text-white">
            Completely Free Forever
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Speech is rendered strictly by your browser and operating system’s free Web Speech API—zero character limits, zero paid API keys, and zero ads.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-slate-950 dark:text-white">
            Private by Architecture
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Page text is read right inside your active tab and never sent to any Cadence server. Preferences stay in local Chrome storage.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-slate-950 dark:text-white">
            Tip for Natural Voices
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            If Chrome only lists standard voices on your laptop, install free Enhanced voices in macOS Spoken Content or Windows Narrator—or run Cadence in Edge for Microsoft’s free Online Natural voices.
          </p>
        </div>
      </section>
    </div>
  );
}
