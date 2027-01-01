import { useMemo, useState } from 'react';
import { Check, Play, Search, Square, Star } from 'lucide-react';
import type { MesmModelId, ReaderSettings, VoiceInfo } from '../types';
import { MESM_VOICES } from '../types';

interface VoicesViewProps {
  voices: VoiceInfo[];
  settings: ReaderSettings;
  previewingVoiceURI: string | null;
  onSelectMesmVoice: (model: MesmModelId) => void;
  onPreviewMesmVoice: (model: MesmModelId, sampleText?: string) => void;
  onSelectVoice: (voiceURI: string) => void;
  onToggleFavorite: (voiceURI: string) => void;
  onPreviewVoice: (voiceURI: string, sampleText?: string) => void;
  onStopPreview: () => void;
  onUpdateSettings: (partial: Partial<ReaderSettings>) => void;
}

type QualityFilter = 'all' | 'recommended' | 'favorites';

export function VoicesView({
  voices,
  settings,
  previewingVoiceURI,
  onSelectMesmVoice,
  onPreviewMesmVoice,
  onSelectVoice,
  onToggleFavorite,
  onPreviewVoice,
  onStopPreview,
  onUpdateSettings,
}: VoicesViewProps) {
  const [search, setSearch] = useState('');
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>('all');
  const [langFilter, setLangFilter] = useState<string>('all');
  const [testPhrase, setTestPhrase] = useState(
    'The difference lives in tiny pauses after commas and clear, natural pacing.'
  );

  const languages = useMemo(() => {
    const map = new Map<string, string>();
    voices.forEach((v) => {
      const code = v.lang.split('-')[0].toLowerCase();
      if (!map.has(code)) {
        map.set(code, v.localeLabel.split('(')[0].trim());
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [voices]);

  const filteredVoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return voices.filter((v) => {
      if (qualityFilter === 'recommended' && v.quality === 'standard') return false;
      if (
        qualityFilter === 'favorites' &&
        !settings.favoriteVoiceURIs.includes(v.voice.voiceURI)
      ) {
        return false;
      }
      if (langFilter !== 'all' && !v.lang.toLowerCase().startsWith(langFilter)) {
        return false;
      }
      if (
        q &&
        !v.name.toLowerCase().includes(q) &&
        !v.cleanName.toLowerCase().includes(q) &&
        !v.localeLabel.toLowerCase().includes(q) &&
        !v.lang.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [langFilter, qualityFilter, search, settings.favoriteVoiceURIs, voices]);

  const recommendedCount = useMemo(
    () => voices.filter((v) => v.quality !== 'standard').length,
    [voices]
  );

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
            Free Voices
          </h1>
          <p className="mt-1.5 text-[15px] text-slate-600 dark:text-slate-400 max-w-2xl">
            mesm-tts (Heart v5.9 WebAssembly, under 1.1 MB) runs locally in your browser and Chrome extension with zero server needed—plus Browser voices stay available offline.
          </p>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          {MESM_VOICES.length} mesm-tts · {voices.length} browser ({recommendedCount} enhanced)
        </div>
      </div>

      {/* Shared Preview Phrase & Speed Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-6 items-end">
        <div>
          <label
            htmlFor="voice-test-phrase"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2"
          >
            Preview sentence
          </label>
          <input
            id="voice-test-phrase"
            type="text"
            value={testPhrase}
            onChange={(e) => setTestPhrase(e.target.value)}
            className="w-full h-10 px-3.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <label htmlFor="voices-speed-slider">Preview speed</label>
            <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {settings.rate.toFixed(2).replace(/\.00$/, '')}×
            </span>
          </div>
          <input
            id="voices-speed-slider"
            type="range"
            min={0.5}
            max={3}
            step={0.05}
            value={settings.rate}
            onChange={(e) => onUpdateSettings({ rate: Number(e.target.value) })}
            className="w-full cadence-range"
          />
        </div>
      </div>

      {/* mesm-tts Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            mesm-tts Voices (Default · Local WASM)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            0.66–1.06 MB · 24 kHz · Context-aware heteronyms (“lives” verb /lɪvz/ vs noun /laɪvz/)
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Voice</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Speed</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {MESM_VOICES.map((mv) => {
                  const isSelected =
                    settings.engineMode === 'mesm' && settings.mesmModel === mv.id;
                  const isPreviewing = previewingVoiceURI === `mesm:${mv.id}`;

                  return (
                    <tr
                      key={mv.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-blue-50/60 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {mv.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {mv.accent}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {mv.sizeLabel}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400 whitespace-nowrap">
                        {mv.speedLabel}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {mv.description}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              isPreviewing
                                ? onStopPreview()
                                : onPreviewMesmVoice(mv.id, testPhrase)
                            }
                            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                          >
                            {isPreviewing ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 fill-current" />
                                <span>Test</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectMesmVoice(mv.id)}
                            className={`h-8 px-3 inline-flex items-center gap-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                            <span>{isSelected ? 'Selected' : 'Use'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Instant Browser & OS Voices Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Browser & OS Voices (Offline)
          </h2>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Robotic legacy voices automatically ranked last
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All voices' },
                { id: 'recommended', label: 'Natural & enhanced' },
                { id: 'favorites', label: `Favorites (${settings.favoriteVoiceURIs.length})` },
              ] as Array<{ id: QualityFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQualityFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  qualityFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search voice or language..."
                className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <select
              aria-label="Filter by language"
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value)}
              className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              <option value="all">All languages</option>
              {languages.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {filteredVoices.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                {voices.length === 0
                  ? 'No system voices detected yet'
                  : 'No voices match these filters'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {voices.length === 0
                  ? 'Use mesm-tts voices above, or open in Chrome, Edge, or Safari for OS voices.'
                  : 'Try clearing the search box or switching to All voices.'}
              </p>
              {voices.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setQualityFilter('all');
                    setLangFilter('all');
                  }}
                  className="mt-2 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Voice</th>
                    <th className="py-3 px-4">Language</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4">Playback</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredVoices.map((info) => {
                    const isSelected =
                      settings.engineMode === 'browser' &&
                      settings.voiceURI === info.voice.voiceURI;
                    const isPreviewing = previewingVoiceURI === info.voice.voiceURI;
                    const isFav = settings.favoriteVoiceURIs.includes(info.voice.voiceURI);

                    return (
                      <tr
                        key={info.voice.voiceURI}
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-blue-50/60 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {info.cleanName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[300px]">
                            {info.name}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {info.localeLabel}{' '}
                          <span className="text-slate-400 font-mono">{info.lang}</span>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              info.quality === 'natural'
                                ? 'font-medium text-blue-700 dark:text-blue-400'
                                : info.quality === 'enhanced'
                                ? 'font-medium text-slate-800 dark:text-slate-200'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {info.qualityLabel}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {info.isLocal ? 'Offline' : 'Online'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(info.voice.voiceURI)}
                              aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
                              className={`w-8 h-8 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                                isFav
                                  ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                isPreviewing
                                  ? onStopPreview()
                                  : onPreviewVoice(info.voice.voiceURI, testPhrase)
                              }
                              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                            >
                              {isPreviewing ? (
                                <>
                                  <Square className="w-3 h-3 fill-current" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Test</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onSelectVoice(info.voice.voiceURI)}
                              className={`h-8 px-3 inline-flex items-center gap-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5" />}
                              <span>{isSelected ? 'Selected' : 'Use'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
