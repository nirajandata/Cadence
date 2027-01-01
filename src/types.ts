export type AppTab = 'reader' | 'voices' | 'extension' | 'install';

export type SpeechEngineMode = 'mesm' | 'browser';

export type MesmModelId = 'v59_hq' | 'v59_turbo';

export type HighlightMode = 'sentence-and-word' | 'sentence' | 'word' | 'underline';

export type HighlightColor = 'amber' | 'blue' | 'mint' | 'lavender';

export type ReaderFont = 'serif' | 'sans';

export type VoiceQuality = 'natural' | 'enhanced' | 'standard';

export interface VoiceInfo {
  voice: SpeechSynthesisVoice;
  name: string;
  cleanName: string;
  lang: string;
  localeLabel: string;
  quality: VoiceQuality;
  qualityLabel: string;
  score: number;
  isLocal: boolean;
  isDefault: boolean;
}

export interface MesmVoiceInfo {
  id: MesmModelId;
  name: string;
  accent: string;
  sizeLabel: string;
  speedLabel: string;
  description: string;
}

export const MESM_VOICES: MesmVoiceInfo[] = [
  {
    id: 'v59_hq',
    name: 'Heart v5.9 HQ',
    accent: 'US English · Female',
    sizeLabel: '1.06 MB',
    speedLabel: '~50×–1,200× RT',
    description: 'Higher quality WebAssembly voice (24 kHz, built-in PLX3 phonemizer, runs offline in browser & extension)',
  },
  {
    id: 'v59_turbo',
    name: 'Heart v5.9 Turbo',
    accent: 'US English · Female',
    sizeLabel: '0.66 MB',
    speedLabel: '~240×–1,641× RT',
    description: 'Ultra-fast WebAssembly voice (24 kHz, instant synthesis in ~11 ms per sentence, runs offline)',
  },
];

export interface ReaderSettings {
  engineMode: SpeechEngineMode;
  mesmModel: MesmModelId;
  smoothText: boolean;
  rate: number;
  pitch: number;
  volume: number;
  voiceURI: string;
  highlightMode: HighlightMode;
  highlightColor: HighlightColor;
  autoScroll: boolean;
  readerFont: ReaderFont;
  fontSize: number;
  pauseBetweenSentencesMs: number;
  darkMode: boolean;
  favoriteVoiceURIs: string[];
  extensionShortcut: string;
}

export interface SampleDocument {
  id: string;
  title: string;
  author: string;
  category: string;
  sourceLabel: string;
  body: string;
}

export interface WordSpan {
  word: string;
  start: number;
  end: number;
}

export interface SentenceSpan {
  index: number;
  paragraphIndex: number;
  text: string;
  words: WordSpan[];
}

export interface ExtensionFile {
  path: string;
  language: 'json' | 'javascript' | 'css' | 'html' | 'markdown';
  description: string;
  content: string;
}
