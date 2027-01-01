import type { HighlightColor, SentenceSpan, VoiceInfo, VoiceQuality, WordSpan } from '../types';

const NATURAL_PATTERNS = [
  /\bnatural\b/i,
  /\bneural\b/i,
  /\bmultilingual\b/i,
  /\bonline\b/i,
  /\baria\b/i,
  /\bjenny\b/i,
  /\bguy\b/i,
  /\bava\b/i,
  /\bandrew\b/i,
  /\bemma\b/i,
  /\bbrian\b/i,
  /\bsonia\b/i,
  /\bryan\b/i,
  /\blibby\b/i,
  /\bclara\b/i,
  /\bnatasha\b/i,
];

const ENHANCED_PATTERNS = [
  /\benhanced\b/i,
  /\bpremium\b/i,
  /\bgoogle\b/i,
  /\bsiri\b/i,
  /\bsamantha\b/i,
  /\bdaniel\b/i,
  /\bmoira\b/i,
  /\btessa\b/i,
  /\bkaren\b/i,
  /\bserena\b/i,
  /\balison\b/i,
  /\bava\b/i,
  /\ballison\b/i,
  /\bmartha\b/i,
  /\barthuro\b/i,
];

const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'sr',
  'jr',
  'st',
  'vs',
  'etc',
  'e.g',
  'i.e',
  'fig',
  'no',
  'vol',
  'inc',
  'ltd',
  'co',
]);

export function formatLocaleLabel(langTag: string): string {
  if (!langTag) return 'Unknown';
  const normalized = langTag.replace(/_/g, '-');
  try {
    const displayNames = new Intl.DisplayNames(['en'], { type: 'language' });
    const formatted = displayNames.of(normalized);
    if (formatted) return formatted;
  } catch {
    // Fallback below
  }
  return normalized;
}

export function cleanVoiceDisplayName(rawName: string): string {
  return rawName
    .replace(/^Microsoft\s+/i, '')
    .replace(/^Google\s+/i, 'Google ')
    .replace(/\s*-\s*English\s*\([^)]+\)/i, '')
    .replace(/\s+Online\s+\(Natural\)/i, '')
    .replace(/\s+\(Natural\)/i, '')
    .replace(/\s+Desktop/i, '')
    .trim();
}

export function classifyVoice(voice: SpeechSynthesisVoice): VoiceInfo {
  const haystack = `${voice.name} ${voice.voiceURI}`;
  let quality: VoiceQuality = 'standard';
  let score = 10;

  if (NATURAL_PATTERNS.some((re) => re.test(haystack))) {
    quality = 'natural';
    score = 100;
  } else if (ENHANCED_PATTERNS.some((re) => re.test(haystack))) {
    quality = 'enhanced';
    score = 65;
  }

  // Boost Microsoft Online Natural & Google US/UK voices slightly for crisp ranking
  if (/microsoft/i.test(voice.name) && /natural|online/i.test(voice.name)) {
    score += 20;
  }
  if (/google/i.test(voice.name)) {
    score += 12;
  }
  if (/enhanced|premium/i.test(voice.name)) {
    score += 15;
  }
  if (/en-US|en-GB|en-AU|en-CA/i.test(voice.lang)) {
    score += 8;
  } else if (/^en\b/i.test(voice.lang)) {
    score += 4;
  }
  if (voice.default) {
    score += 3;
  }
  // Demote clearly novelty voices
  if (
    /\b(zarvox|trinoids|whisper|bubbles|bells|boing|deranged|good news|bad news|hysterical|organ|cellos|pipe organ|albert|fred|jester|superstar|wobble|bahh)\b/i.test(
      voice.name
    )
  ) {
    quality = 'standard';
    score = 1;
  }

  const qualityLabel =
    quality === 'natural'
      ? 'Natural'
      : quality === 'enhanced'
      ? 'Enhanced'
      : 'Standard';

  return {
    voice,
    name: voice.name,
    cleanName: cleanVoiceDisplayName(voice.name),
    lang: voice.lang || 'en-US',
    localeLabel: formatLocaleLabel(voice.lang || 'en-US'),
    quality,
    qualityLabel,
    score,
    isLocal: Boolean(voice.localService),
    isDefault: Boolean(voice.default),
  };
}

export function rankVoices(voices: SpeechSynthesisVoice[]): VoiceInfo[] {
  return voices
    .map(classifyVoice)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name);
    });
}

export function tokenizeWords(sentence: string): WordSpan[] {
  const words: WordSpan[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sentence)) !== null) {
    words.push({
      word: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return words;
}

export function splitIntoSentences(text: string): SentenceSpan[] {
  const paragraphs = text
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const results: SentenceSpan[] = [];
  let globalIndex = 0;

  paragraphs.forEach((paragraph, paragraphIndex) => {
    const rawParts: string[] = [];
    let buffer = '';
    let i = 0;

    while (i < paragraph.length) {
      const char = paragraph[i];
      buffer += char;

      const isTerminator = char === '.' || char === '!' || char === '?';
      if (isTerminator) {
        // Consume closing quotes/brackets or ellipsis dots
        while (
          i + 1 < paragraph.length &&
          /[."'”’)\]]/.test(paragraph[i + 1])
        ) {
          i += 1;
          buffer += paragraph[i];
        }

        const nextChar = paragraph[i + 1];
        const endsWithSpaceOrEnd = nextChar === undefined || /\s/.test(nextChar);

        if (endsWithSpaceOrEnd) {
          const prevWordMatch = buffer
            .trim()
            .replace(/[.!?"'”’)\]]+$/g, '')
            .split(/\s+/)
            .pop();
          const normalizedPrev = (prevWordMatch || '').toLowerCase();
          const isDecimal = /\d\.\d/.test(buffer.slice(-4));
          const isAbbrev = ABBREVIATIONS.has(normalizedPrev);
          const isSingleInitial = /^[a-z]\.$/i.test(prevWordMatch ? `${prevWordMatch}.` : '');

          if (!isDecimal && !isAbbrev && !isSingleInitial) {
            const trimmed = buffer.trim();
            if (trimmed) {
              rawParts.push(trimmed);
            }
            buffer = '';
            // Skip following whitespace
            while (i + 1 < paragraph.length && /\s/.test(paragraph[i + 1])) {
              i += 1;
            }
          }
        }
      }
      i += 1;
    }

    const tail = buffer.trim();
    if (tail) {
      rawParts.push(tail);
    }

    rawParts.forEach((sentenceText) => {
      results.push({
        index: globalIndex,
        paragraphIndex,
        text: sentenceText,
        words: tokenizeWords(sentenceText),
      });
      globalIndex += 1;
    });
  });

  return results;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function estimateReadingSeconds(wordCount: number, rate: number): number {
  const safeRate = Math.max(0.5, Math.min(3, rate || 1));
  // Baseline natural speech ~155 WPM at 1.0x
  const wpm = 155 * safeRate;
  return (wordCount / wpm) * 60;
}

export function findWordIndexAtChar(words: WordSpan[], charIndex: number): number {
  for (let i = 0; i < words.length; i += 1) {
    if (charIndex >= words[i].start && charIndex < words[i].end) {
      return i;
    }
    if (charIndex < words[i].start) {
      return Math.max(0, i - 1);
    }
  }
  return Math.max(0, words.length - 1);
}

export interface HighlightTheme {
  label: string;
  swatchHex: string;
  sentenceClass: string;
  wordClass: string;
  underlineClass: string;
}

export const HIGHLIGHT_THEMES: Record<HighlightColor, HighlightTheme> = {
  amber: {
    label: 'Warm Amber',
    swatchHex: '#FACC15',
    sentenceClass: 'bg-amber-100/65 dark:bg-amber-500/15',
    wordClass: 'bg-amber-300/95 text-slate-950 dark:bg-amber-400/90 dark:text-slate-950',
    underlineClass: 'decoration-amber-500 dark:decoration-amber-400',
  },
  blue: {
    label: 'Cobalt Sky',
    swatchHex: '#3B82F6',
    sentenceClass: 'bg-blue-100/65 dark:bg-blue-500/15',
    wordClass: 'bg-blue-300/90 text-slate-950 dark:bg-blue-400/90 dark:text-slate-950',
    underlineClass: 'decoration-blue-600 dark:decoration-blue-400',
  },
  mint: {
    label: 'Sage Mint',
    swatchHex: '#10B981',
    sentenceClass: 'bg-emerald-100/60 dark:bg-emerald-500/15',
    wordClass: 'bg-emerald-300/90 text-slate-950 dark:bg-emerald-400/85 dark:text-slate-950',
    underlineClass: 'decoration-emerald-600 dark:decoration-emerald-400',
  },
  lavender: {
    label: 'Soft Violet',
    swatchHex: '#8B5CF6',
    sentenceClass: 'bg-violet-100/65 dark:bg-violet-500/15',
    wordClass: 'bg-violet-300/90 text-slate-950 dark:bg-violet-400/85 dark:text-slate-950',
    underlineClass: 'decoration-violet-600 dark:decoration-violet-400',
  },
};

export const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
