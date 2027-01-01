/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { AppTab, ReaderSettings } from './types';
import type { LoadedPdfDocument } from './utils/pdfDocument';
import { SAMPLE_DOCUMENTS } from './data/samples';
import { useSpeechEngine } from './hooks/useSpeechEngine';
import { downloadExtensionZip } from './utils/extensionGenerator';
import { Header } from './components/Header';
import { ReaderView } from './components/ReaderView';
import { VoicesView } from './components/VoicesView';
import { ExtensionView } from './components/ExtensionView';
import { InstallView } from './components/InstallView';

const STORAGE_KEY = 'cadence_reader_settings_v5';
const LEGACY_STORAGE_KEYS = [
  'cadence_reader_settings_v4',
  'cadence_reader_settings_v3',
  'cadence_reader_settings_v2',
  'cadence_reader_settings_v1',
];

const DEFAULT_SETTINGS: ReaderSettings = {
  engineMode: 'mesm',
  mesmModel: 'v59_hq',
  smoothText: true,
  rate: 1.0,
  pitch: 0.98,
  volume: 1.0,
  voiceURI: '',
  highlightMode: 'sentence-and-word',
  highlightColor: 'amber',
  autoScroll: true,
  readerFont: 'serif',
  fontSize: 18,
  pauseBetweenSentencesMs: 120,
  darkMode: true,
  favoriteVoiceURIs: [],
  extensionShortcut: 'Alt+Shift+R',
};

function loadSavedSettings(): ReaderSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        engineMode: parsed.engineMode === 'browser' ? 'browser' : 'mesm',
        mesmModel: parsed.mesmModel === 'v59_turbo' ? 'v59_turbo' : 'v59_hq',
        favoriteVoiceURIs: Array.isArray(parsed.favoriteVoiceURIs)
          ? parsed.favoriteVoiceURIs
          : [],
      };
    }
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacy = window.localStorage.getItem(legacyKey);
      if (legacy) {
        const parsed = JSON.parse(legacy) as Partial<ReaderSettings>;
        return {
          ...DEFAULT_SETTINGS,
          rate: typeof parsed.rate === 'number' ? parsed.rate : 1.0,
          pitch: typeof parsed.pitch === 'number' ? parsed.pitch : 0.98,
          voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
          highlightMode: parsed.highlightMode || 'sentence-and-word',
          highlightColor: parsed.highlightColor || 'amber',
          autoScroll: typeof parsed.autoScroll === 'boolean' ? parsed.autoScroll : true,
          readerFont: parsed.readerFont === 'sans' ? 'sans' : 'serif',
          fontSize: typeof parsed.fontSize === 'number' ? parsed.fontSize : 18,
          darkMode: true,
          favoriteVoiceURIs: Array.isArray(parsed.favoriteVoiceURIs)
            ? parsed.favoriteVoiceURIs
            : [],
        };
      }
    }
    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('reader');
  const [settings, setSettings] = useState<ReaderSettings>(() => loadSavedSettings());
  const [activeDocId, setActiveDocId] = useState<string>(SAMPLE_DOCUMENTS[0].id);
  const [customTitle, setCustomTitle] = useState<string>('My Pasted Text');
  const [customText, setCustomText] = useState<string>(
    'Paste any article, email, newsletter, or study notes here to hear it read aloud with mesm-tts and live word highlighting.'
  );
  const [loadedPdf, setLoadedPdf] = useState<LoadedPdfDocument | null>(null);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.darkMode);
  }, [settings.darkMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage unavailable
    }
  }, [settings]);

  const activeText = useMemo(() => {
    if (activeDocId === 'pdf' && loadedPdf) {
      return loadedPdf.sentences.map((s) => s.text).join(' ');
    }
    if (activeDocId === 'custom') return customText;
    return (
      SAMPLE_DOCUMENTS.find((d) => d.id === activeDocId)?.body ||
      SAMPLE_DOCUMENTS[0].body
    );
  }, [activeDocId, customText, loadedPdf]);

  const handleAutoSelectVoice = useCallback((voiceURI: string) => {
    setSettings((prev) => (prev.voiceURI ? prev : { ...prev, voiceURI }));
  }, []);

  const engine = useSpeechEngine({
    text: activeText,
    overrideSentences:
      activeDocId === 'pdf' && loadedPdf ? loadedPdf.sentenceSpans : undefined,
    settings,
    onVoiceAutoSelect: handleAutoSelectVoice,
  });

  const handleLoadPdf = useCallback((nextPdf: LoadedPdfDocument) => {
    setLoadedPdf((prev) => {
      if (prev) void prev.destroy();
      return nextPdf;
    });
    setActiveDocId('pdf');
  }, []);

  const handleClosePdf = useCallback(() => {
    setLoadedPdf((prev) => {
      if (prev) void prev.destroy();
      return null;
    });
    setActiveDocId(SAMPLE_DOCUMENTS[0].id);
  }, []);

  const handleUpdateSettings = useCallback(
    (partial: Partial<ReaderSettings>, restartSpeech = false) => {
      setSettings((prev) => ({ ...prev, ...partial }));
      if (restartSpeech) {
        window.setTimeout(() => engine.restartIfPlaying(), 30);
      }
    },
    [engine]
  );

  const handleToggleFavorite = useCallback((voiceURI: string) => {
    setSettings((prev) => {
      const exists = prev.favoriteVoiceURIs.includes(voiceURI);
      return {
        ...prev,
        favoriteVoiceURIs: exists
          ? prev.favoriteVoiceURIs.filter((id) => id !== voiceURI)
          : [...prev.favoriteVoiceURIs, voiceURI],
      };
    });
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const handleDownloadExtension = useCallback(async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadExtensionZip(settings);
      showToast('Downloaded cadence-read-aloud-extension.zip');
    } catch {
      showToast('Could not build extension archive in this browser.');
    } finally {
      setIsDownloading(false);
    }
  }, [isDownloading, settings, showToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (activeTab !== 'reader') return;

      if (event.code === 'Space') {
        event.preventDefault();
        engine.togglePlayPause();
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        engine.skipNext();
      } else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        engine.skipPrev();
      } else if (event.code === 'ArrowUp') {
        event.preventDefault();
        handleUpdateSettings(
          { rate: Math.min(3, Number((settings.rate + 0.1).toFixed(2))) },
          true
        );
      } else if (event.code === 'ArrowDown') {
        event.preventDefault();
        handleUpdateSettings(
          { rate: Math.max(0.5, Number((settings.rate - 0.1).toFixed(2))) },
          true
        );
      } else if (event.code === 'Escape') {
        engine.stop();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, engine, handleUpdateSettings, settings.rate]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownload={handleDownloadExtension}
        isDownloading={isDownloading}
      />

      <main className="flex-1">
        {activeTab === 'reader' && (
          <ReaderView
            documents={SAMPLE_DOCUMENTS}
            activeDocId={activeDocId}
            customTitle={customTitle}
            customText={customText}
            loadedPdf={loadedPdf}
            onSelectDoc={setActiveDocId}
            onCustomChange={(title, text) => {
              setCustomTitle(title);
              setCustomText(text);
            }}
            onLoadPdf={handleLoadPdf}
            onClosePdf={handleClosePdf}
            onNotify={showToast}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            voices={engine.voices}
            sentences={engine.sentences}
            status={engine.status}
            currentSentenceIndex={engine.currentSentenceIndex}
            currentWordIndex={engine.currentWordIndex}
            error={engine.error}
            isSupported={engine.isSupported}
            isSynthesizing={engine.isSynthesizing}
            onTogglePlayPause={engine.togglePlayPause}
            onPlayFromSentence={engine.playFromSentence}
            onStop={engine.stop}
            onSkipPrev={engine.skipPrev}
            onSkipNext={engine.skipNext}
          />
        )}

        {activeTab === 'voices' && (
          <VoicesView
            voices={engine.voices}
            settings={settings}
            previewingVoiceURI={engine.previewingVoiceURI}
            onSelectMesmVoice={(mesmModel) => {
              handleUpdateSettings({ engineMode: 'mesm', mesmModel }, true);
              showToast(`mesm-tts ${mesmModel === 'v59_turbo' ? 'Turbo' : 'HQ'} selected`);
            }}
            onPreviewMesmVoice={engine.previewMesmVoice}
            onSelectVoice={(voiceURI) => {
              handleUpdateSettings({ engineMode: 'browser', voiceURI }, true);
              showToast('Browser voice selected');
            }}
            onToggleFavorite={handleToggleFavorite}
            onPreviewVoice={engine.previewVoice}
            onStopPreview={engine.stopPreview}
            onUpdateSettings={(partial) => handleUpdateSettings(partial, false)}
          />
        )}

        {activeTab === 'extension' && (
          <ExtensionView
            settings={settings}
            voices={engine.voices}
            onUpdateSettings={handleUpdateSettings}
            onPreviewVoice={(voiceURI) =>
              settings.engineMode === 'mesm'
                ? engine.previewMesmVoice(settings.mesmModel)
                : engine.previewVoice(voiceURI)
            }
            onDownload={handleDownloadExtension}
            isDownloading={isDownloading}
            onJumpToReaderAndPlay={() => {
              setActiveTab('reader');
              window.setTimeout(() => engine.playFromSentence(0), 60);
            }}
          />
        )}

        {activeTab === 'install' && (
          <InstallView
            onDownload={handleDownloadExtension}
            isDownloading={isDownloading}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200 dark:border-slate-800 py-6">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Cadence — Free mesm-tts Read Aloud & Chrome Extension Builder</span>
          <button
            type="button"
            onClick={() => setActiveTab('install')}
            className="hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4 cursor-pointer"
          >
            How to load unpacked in Chrome
          </button>
        </div>
      </footer>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-medium shadow-lg"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
