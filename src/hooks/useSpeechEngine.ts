import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MesmModelId, ReaderSettings, SentenceSpan, VoiceInfo } from '../types';
import { synthesizeMesmBlob } from '../utils/mesmClient';
import {
  findWordIndexAtChar,
  normalizeForSpeech,
  rankVoices,
  splitIntoSentences,
} from '../utils/speechUtils';

export type PlaybackStatus = 'idle' | 'playing' | 'paused';

interface UseSpeechEngineOptions {
  text: string;
  overrideSentences?: SentenceSpan[];
  settings: ReaderSettings;
  onVoiceAutoSelect?: (voiceURI: string) => void;
}

function buildWordWeightStops(words: Array<{ word: string }>): number[] {
  if (words.length === 0) return [];
  const weights = words.map((w) => {
    let wt = Math.max(1.5, w.word.length * 0.85 + 1.2);
    if (/[,;:]$/.test(w.word)) wt += 2.2;
    if (/[.!?]["'”’)]*$/.test(w.word)) wt += 3.0;
    return wt;
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return weights.map((wt) => {
    acc += wt / total;
    return acc;
  });
}

function findWordIndexAtProgress(stops: number[], progress: number): number {
  if (stops.length === 0) return -1;
  const p = Math.max(0, Math.min(0.9999, progress));
  for (let i = 0; i < stops.length; i += 1) {
    if (p <= stops[i]) return i;
  }
  return stops.length - 1;
}

export function useSpeechEngine({
  text,
  overrideSentences,
  settings,
  onVoiceAutoSelect,
}: UseSpeechEngineOptions) {
  const isBrowserSpeechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;

  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState<number>(0);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [error, setError] = useState<string | null>(null);
  const [previewingVoiceURI, setPreviewingVoiceURI] = useState<string | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);

  const sentences: SentenceSpan[] = useMemo(
    () => overrideSentences ?? splitIntoSentences(text),
    [overrideSentences, text]
  );

  const statusRef = useRef<PlaybackStatus>('idle');
  const sentenceIndexRef = useRef<number>(0);
  const settingsRef = useRef<ReaderSettings>(settings);
  const voicesRef = useRef<VoiceInfo[]>([]);
  const sentencesRef = useRef<SentenceSpan[]>(sentences);
  const boundarySeenRef = useRef<boolean>(false);
  const fallbackTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const sentenceDelayTimerRef = useRef<number | null>(null);
  const runTokenRef = useRef<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inflightRef = useRef<Map<string, Promise<string>>>(new Map());

  statusRef.current = status;
  sentenceIndexRef.current = currentSentenceIndex;
  settingsRef.current = settings;
  voicesRef.current = voices;
  sentencesRef.current = sentences;

  const clearTimers = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sentenceDelayTimerRef.current !== null) {
      window.clearTimeout(sentenceDelayTimerRef.current);
      sentenceDelayTimerRef.current = null;
    }
  }, []);

  const stopAudioEls = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.onended = null;
      previewAudioRef.current.onerror = null;
      previewAudioRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isBrowserSpeechSupported) return;

    const loadVoices = () => {
      const raw = window.speechSynthesis.getVoices();
      if (!raw || raw.length === 0) return;
      const ranked = rankVoices(raw);
      setVoices(ranked);

      if (onVoiceAutoSelect) {
        const current = settingsRef.current.voiceURI;
        const stillExists = current && ranked.some((v) => v.voice.voiceURI === current);
        if (!stillExists && ranked.length > 0) {
          onVoiceAutoSelect(ranked[0].voice.voiceURI);
        }
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    const retry = window.setTimeout(loadVoices, 350);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      window.clearTimeout(retry);
    };
  }, [isBrowserSpeechSupported, onVoiceAutoSelect]);

  useEffect(() => {
    runTokenRef.current += 1;
    clearTimers();
    stopAudioEls();
    if (isBrowserSpeechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSynthesizing(false);
    setStatus('idle');
    setCurrentSentenceIndex(0);
    setCurrentWordIndex(-1);
    setError(null);
  }, [text, clearTimers, stopAudioEls, isBrowserSpeechSupported]);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      runTokenRef.current += 1;
      clearTimers();
      stopAudioEls();
      if (isBrowserSpeechSupported) {
        window.speechSynthesis.cancel();
      }
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, [clearTimers, stopAudioEls, isBrowserSpeechSupported]);

  const fetchMesmAudioUrl = useCallback(
    async (sentenceText: string, model: MesmModelId, speed: number): Promise<string> => {
      const spoken = settingsRef.current.smoothText
        ? normalizeForSpeech(sentenceText)
        : sentenceText;
      const bucketSpeed = Math.max(0.5, Math.min(3.0, Math.round(speed * 20) / 20));
      const key = `${model}::${bucketSpeed.toFixed(2)}::${spoken}`;

      const cached = audioCacheRef.current.get(key);
      if (cached) return cached;

      const existing = inflightRef.current.get(key);
      if (existing) return existing;

      const req = synthesizeMesmBlob(spoken, model, bucketSpeed)
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          audioCacheRef.current.set(key, url);
          return url;
        })
        .finally(() => {
          inflightRef.current.delete(key);
        });

      inflightRef.current.set(key, req);
      return req;
    },
    []
  );

  const startWordRaf = useCallback(
    (audio: HTMLAudioElement, sentence: SentenceSpan, token: number) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      const stops = buildWordWeightStops(sentence.words);
      let lastIdx = -1;

      const tick = () => {
        if (
          runTokenRef.current !== token ||
          statusRef.current !== 'playing' ||
          audioRef.current !== audio
        ) {
          return;
        }
        if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
          const idx = findWordIndexAtProgress(stops, audio.currentTime / audio.duration);
          if (idx !== lastIdx) {
            lastIdx = idx;
            setCurrentWordIndex(idx);
          }
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    []
  );

  const speakBrowserSentence = useCallback(
    (index: number, token: number) => {
      if (!isBrowserSpeechSupported) {
        setError('Your browser does not support Web Speech synthesis.');
        return;
      }

      const list = sentencesRef.current;
      if (index < 0 || index >= list.length) {
        clearTimers();
        setStatus('idle');
        setCurrentSentenceIndex(0);
        setCurrentWordIndex(-1);
        return;
      }

      clearTimers();
      stopAudioEls();
      setPreviewingVoiceURI(null);
      setError(null);

      const sentence = list[index];
      const activeSettings = settingsRef.current;
      const spokenText = activeSettings.smoothText
        ? normalizeForSpeech(sentence.text)
        : sentence.text;
      const utterance = new SpeechSynthesisUtterance(spokenText);

      const selectedInfo =
        voicesRef.current.find((v) => v.voice.voiceURI === activeSettings.voiceURI) ||
        voicesRef.current[0];

      if (selectedInfo) {
        utterance.voice = selectedInfo.voice;
        utterance.lang = selectedInfo.lang;
      }
      utterance.rate = Math.max(0.5, Math.min(3, activeSettings.rate));
      utterance.pitch = Math.max(0.5, Math.min(1.5, activeSettings.pitch));
      utterance.volume = Math.max(0, Math.min(1, activeSettings.volume));

      setCurrentSentenceIndex(index);
      setCurrentWordIndex(0);
      setStatus('playing');
      boundarySeenRef.current = false;

      const wordCount = Math.max(1, sentence.words.length);
      const msPerWord = Math.max(95, Math.round(60000 / (160 * utterance.rate)));
      let fallbackIdx = 0;

      const startFallback = window.setTimeout(() => {
        if (
          runTokenRef.current !== token ||
          boundarySeenRef.current ||
          statusRef.current !== 'playing'
        ) {
          return;
        }
        fallbackTimerRef.current = window.setInterval(() => {
          if (
            runTokenRef.current !== token ||
            boundarySeenRef.current ||
            statusRef.current !== 'playing'
          ) {
            if (fallbackTimerRef.current !== null) {
              window.clearInterval(fallbackTimerRef.current);
              fallbackTimerRef.current = null;
            }
            return;
          }
          fallbackIdx += 1;
          if (fallbackIdx < wordCount) {
            setCurrentWordIndex(fallbackIdx);
          } else if (fallbackTimerRef.current !== null) {
            window.clearInterval(fallbackTimerRef.current);
            fallbackTimerRef.current = null;
          }
        }, msPerWord);
      }, 280);

      utterance.onboundary = (event: SpeechSynthesisEvent) => {
        if (runTokenRef.current !== token) return;
        if (event.name === 'word' || typeof event.charIndex === 'number') {
          boundarySeenRef.current = true;
          if (fallbackTimerRef.current !== null) {
            window.clearInterval(fallbackTimerRef.current);
            fallbackTimerRef.current = null;
          }
          const idx = findWordIndexAtChar(sentence.words, event.charIndex);
          setCurrentWordIndex(idx);
        }
      };

      utterance.onend = () => {
        window.clearTimeout(startFallback);
        clearTimers();
        if (runTokenRef.current !== token || statusRef.current !== 'playing') return;

        const nextIdx = index + 1;
        if (nextIdx < sentencesRef.current.length) {
          const delay = Math.max(0, settingsRef.current.pauseBetweenSentencesMs);
          sentenceDelayTimerRef.current = window.setTimeout(() => {
            if (runTokenRef.current === token && statusRef.current === 'playing') {
              speakBrowserSentence(nextIdx, token);
            }
          }, delay);
        } else {
          setStatus('idle');
          setCurrentSentenceIndex(0);
          setCurrentWordIndex(-1);
        }
      };

      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        window.clearTimeout(startFallback);
        clearTimers();
        if (runTokenRef.current !== token) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        setError(`Playback paused (${event.error}). Try selecting another voice.`);
        setStatus('idle');
      };

      window.speechSynthesis.speak(utterance);
    },
    [clearTimers, isBrowserSpeechSupported, stopAudioEls]
  );

  const speakMesmSentence = useCallback(
    async (index: number, token: number) => {
      const list = sentencesRef.current;
      if (index < 0 || index >= list.length) {
        clearTimers();
        stopAudioEls();
        setIsSynthesizing(false);
        setStatus('idle');
        setCurrentSentenceIndex(0);
        setCurrentWordIndex(-1);
        return;
      }

      clearTimers();
      stopAudioEls();
      setPreviewingVoiceURI(null);
      setError(null);
      setCurrentSentenceIndex(index);
      setCurrentWordIndex(0);
      setStatus('playing');
      setIsSynthesizing(true);

      const sentence = list[index];
      const activeSettings = settingsRef.current;

      try {
        const audioUrl = await fetchMesmAudioUrl(
          sentence.text,
          activeSettings.mesmModel,
          activeSettings.rate
        );
        if (runTokenRef.current !== token) {
          setIsSynthesizing(false);
          return;
        }

        setIsSynthesizing(false);
        const audio = new Audio(audioUrl);
        audio.volume = Math.max(0, Math.min(1, settingsRef.current.volume));
        audioRef.current = audio;

        // Pre-buffer the next sentence so transitions are instant
        const nextIdx = index + 1;
        if (nextIdx < sentencesRef.current.length) {
          fetchMesmAudioUrl(
            sentencesRef.current[nextIdx].text,
            settingsRef.current.mesmModel,
            settingsRef.current.rate
          ).catch(() => {
            // Silently ignore prefetch failures
          });
        }

        audio.onended = () => {
          clearTimers();
          if (runTokenRef.current !== token || statusRef.current !== 'playing') return;
          const next = index + 1;
          if (next < sentencesRef.current.length) {
            const delay = Math.max(0, settingsRef.current.pauseBetweenSentencesMs);
            sentenceDelayTimerRef.current = window.setTimeout(() => {
              if (runTokenRef.current === token && statusRef.current === 'playing') {
                void speakMesmSentence(next, token);
              }
            }, delay);
          } else {
            setStatus('idle');
            setCurrentSentenceIndex(0);
            setCurrentWordIndex(-1);
          }
        };

        audio.onerror = () => {
          clearTimers();
          if (runTokenRef.current !== token) return;
          setError('mesm-tts playback failed. Falling back to Browser voices.');
          speakBrowserSentence(index, token);
        };

        await audio.play();
        if (runTokenRef.current === token && statusRef.current === 'playing') {
          startWordRaf(audio, sentence, token);
        }
      } catch {
        if (runTokenRef.current !== token) return;
        setIsSynthesizing(false);
        setError('mesm-tts could not start in this browser. Switched to Browser voice.');
        speakBrowserSentence(index, token);
      }
    },
    [clearTimers, fetchMesmAudioUrl, speakBrowserSentence, startWordRaf, stopAudioEls]
  );

  const playFromSentence = useCallback(
    (index: number) => {
      if (sentencesRef.current.length === 0) return;
      const clamped = Math.max(0, Math.min(index, sentencesRef.current.length - 1));
      runTokenRef.current += 1;
      const token = runTokenRef.current;
      clearTimers();
      stopAudioEls();
      if (isBrowserSpeechSupported) {
        window.speechSynthesis.cancel();
      }

      if (settingsRef.current.engineMode === 'mesm') {
        void speakMesmSentence(clamped, token);
      } else {
        window.setTimeout(() => {
          if (runTokenRef.current === token) {
            speakBrowserSentence(clamped, token);
          }
        }, 25);
      }
    },
    [clearTimers, isBrowserSpeechSupported, speakBrowserSentence, speakMesmSentence, stopAudioEls]
  );

  const togglePlayPause = useCallback(() => {
    if (settingsRef.current.engineMode === 'mesm') {
      if (statusRef.current === 'playing' && audioRef.current) {
        clearTimers();
        audioRef.current.pause();
        setStatus('paused');
        return;
      }
      if (statusRef.current === 'paused' && audioRef.current) {
        const audio = audioRef.current;
        const sentence = sentencesRef.current[sentenceIndexRef.current];
        const token = runTokenRef.current;
        setStatus('playing');
        void audio.play().then(() => {
          if (sentence && runTokenRef.current === token) {
            startWordRaf(audio, sentence, token);
          }
        });
        return;
      }
      playFromSentence(sentenceIndexRef.current);
      return;
    }

    if (!isBrowserSpeechSupported) {
      setError('Your browser does not support Web Speech synthesis.');
      return;
    }

    if (statusRef.current === 'playing') {
      clearTimers();
      window.speechSynthesis.pause();
      setStatus('paused');
      return;
    }

    if (statusRef.current === 'paused') {
      window.speechSynthesis.resume();
      setStatus('playing');
      window.setTimeout(() => {
        if (statusRef.current === 'playing' && !window.speechSynthesis.speaking) {
          playFromSentence(sentenceIndexRef.current);
        }
      }, 150);
      return;
    }

    playFromSentence(sentenceIndexRef.current);
  }, [clearTimers, isBrowserSpeechSupported, playFromSentence, startWordRaf]);

  const stop = useCallback(() => {
    runTokenRef.current += 1;
    clearTimers();
    stopAudioEls();
    if (isBrowserSpeechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSynthesizing(false);
    setPreviewingVoiceURI(null);
    setStatus('idle');
    setCurrentSentenceIndex(0);
    setCurrentWordIndex(-1);
  }, [clearTimers, isBrowserSpeechSupported, stopAudioEls]);

  const skipNext = useCallback(() => {
    const next = Math.min(sentencesRef.current.length - 1, sentenceIndexRef.current + 1);
    if (statusRef.current === 'idle') {
      setCurrentSentenceIndex(next);
      setCurrentWordIndex(-1);
    } else {
      playFromSentence(next);
    }
  }, [playFromSentence]);

  const skipPrev = useCallback(() => {
    const prev = Math.max(0, sentenceIndexRef.current - 1);
    if (statusRef.current === 'idle') {
      setCurrentSentenceIndex(prev);
      setCurrentWordIndex(-1);
    } else {
      playFromSentence(prev);
    }
  }, [playFromSentence]);

  const restartIfPlaying = useCallback(() => {
    if (statusRef.current === 'playing') {
      playFromSentence(sentenceIndexRef.current);
    }
  }, [playFromSentence]);

  const previewMesmVoice = useCallback(
    async (model: MesmModelId, sampleText?: string) => {
      runTokenRef.current += 1;
      const token = runTokenRef.current;
      clearTimers();
      stopAudioEls();
      if (isBrowserSpeechSupported) {
        window.speechSynthesis.cancel();
      }
      setStatus('idle');
      setCurrentWordIndex(-1);
      setPreviewingVoiceURI(`mesm:${model}`);
      setIsSynthesizing(true);

      try {
        const line =
          sampleText?.trim() ||
          'The difference lives in tiny pauses between clauses and clear, natural pacing.';
        const url = await fetchMesmAudioUrl(line, model, settingsRef.current.rate);
        if (runTokenRef.current !== token) return;

        setIsSynthesizing(false);
        const audio = new Audio(url);
        audio.volume = Math.max(0, Math.min(1, settingsRef.current.volume));
        previewAudioRef.current = audio;
        audio.onended = () => {
          setPreviewingVoiceURI((prev) => (prev === `mesm:${model}` ? null : prev));
        };
        audio.onerror = () => {
          setPreviewingVoiceURI((prev) => (prev === `mesm:${model}` ? null : prev));
        };
        await audio.play();
      } catch {
        setIsSynthesizing(false);
        setPreviewingVoiceURI(null);
        setError('Could not preview mesm-tts right now.');
      }
    },
    [clearTimers, fetchMesmAudioUrl, isBrowserSpeechSupported, stopAudioEls]
  );

  const previewVoice = useCallback(
    (voiceURI: string, sampleText?: string) => {
      if (!isBrowserSpeechSupported) return;
      const target = voicesRef.current.find((v) => v.voice.voiceURI === voiceURI);
      if (!target) return;

      runTokenRef.current += 1;
      clearTimers();
      stopAudioEls();
      window.speechSynthesis.cancel();
      setStatus('idle');
      setCurrentWordIndex(-1);
      setPreviewingVoiceURI(voiceURI);

      const line =
        sampleText?.trim() ||
        'The difference lives in tiny pauses between clauses and clear, natural pacing.';

      const utterance = new SpeechSynthesisUtterance(
        settingsRef.current.smoothText ? normalizeForSpeech(line) : line
      );
      utterance.voice = target.voice;
      utterance.lang = target.lang;
      utterance.rate = Math.max(0.5, Math.min(3, settingsRef.current.rate));
      utterance.pitch = Math.max(0.5, Math.min(1.5, settingsRef.current.pitch));
      utterance.volume = Math.max(0, Math.min(1, settingsRef.current.volume));

      utterance.onend = () => {
        setPreviewingVoiceURI((prev) => (prev === voiceURI ? null : prev));
      };
      utterance.onerror = () => {
        setPreviewingVoiceURI((prev) => (prev === voiceURI ? null : prev));
      };

      window.setTimeout(() => {
        window.speechSynthesis.speak(utterance);
      }, 25);
    },
    [clearTimers, isBrowserSpeechSupported, stopAudioEls]
  );

  const stopPreview = useCallback(() => {
    stopAudioEls();
    if (isBrowserSpeechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSynthesizing(false);
    setPreviewingVoiceURI(null);
  }, [isBrowserSpeechSupported, stopAudioEls]);

  return {
    isSupported: isBrowserSpeechSupported,
    voices,
    sentences,
    status,
    currentSentenceIndex,
    currentWordIndex,
    error,
    previewingVoiceURI,
    isSynthesizing,
    togglePlayPause,
    playFromSentence,
    stop,
    skipNext,
    skipPrev,
    restartIfPlaying,
    previewVoice,
    previewMesmVoice,
    stopPreview,
  };
}
