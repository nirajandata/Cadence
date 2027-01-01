export type AppTab = 'reader' | 'voices' | 'extension' | 'install';

export type SpeechEngineMode = 'tinytts' | 'browser';

export type TinySpeaker = 'FEMALE' | 'MALE';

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

export interface TinyVoiceInfo {
  id: TinySpeaker;
  name: string;
  accent: string;
  gender: 'Female' | 'Male';
  description: string;
}

export const TINY_VOICES: TinyVoiceInfo[] = [
  {
    id: 'FEMALE',
    name: 'TinyTTS Female',
    accent: 'American English',
    gender: 'Female',
    description: '44.1 kHz lightweight neural voice (1.6M params · CMU dictionary pronunciation)',
  },
  {
    id: 'MALE',
    name: 'TinyTTS Male',
    accent: 'American English',
    gender: 'Male',
    description: '44.1 kHz lightweight neural voice (1.6M params · crisp CPU synthesis)',
  },
];

export interface ReaderSettings {
  engineMode: SpeechEngineMode;
  tinySpeaker: TinySpeaker;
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
