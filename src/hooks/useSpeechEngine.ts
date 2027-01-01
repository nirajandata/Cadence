import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReaderSettings, SentenceSpan, VoiceInfo } from '../types';
import { findWordIndexAtChar, rankVoices, splitIntoSentences } from '../utils/speechUtils';

export type PlaybackStatus = 'idle' | 'playing' | 'paused';

interface UseSpeechEngineOptions {
  text: string;
  settings: ReaderSettings;
  onVoiceAutoSelect?: (voiceURI: string) => void;
}

export function useSpeechEngine({
  text,
  settings,
  onVoiceAutoSelect,
}: UseSpeechEngineOptions) {
  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState<number>(0);
  const [currentWordIndex, setCurrentWordIndex] = useState<number>(-1);
  const [error, setError] = useState<string | null>(null);
  const [previewingVoiceURI, setPreviewingVoiceURI] = useState<string | null>(null);

  const sentences: SentenceSpan[] = useMemo(() => splitIntoSentences(text), [text]);

  const statusRef = useRef<PlaybackStatus>('idle');
  const sentenceIndexRef = useRef<number>(0);
  const settingsRef = useRef<ReaderSettings>(settings);
  const voicesRef = useRef<VoiceInfo[]>([]);
  const sentencesRef = useRef<SentenceSpan[]>(sentences);
  const boundarySeenRef = useRef<boolean>(false);
  const fallbackTimerRef = useRef<number | null>(null);
  const sentenceDelayTimerRef = useRef<number | null>(null);
  const runTokenRef = useRef<number>(0);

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
    if (sentenceDelayTimerRef.current !== null) {
      window.clearTimeout(sentenceDelayTimerRef.current);
      sentenceDelayTimerRef.current = null;
    }
  }, []);

  // Load and rank browser voices
  useEffect(() => {
    if (!isSupported) return;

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
    // Retry briefly for browsers that populate asynchronously without firing event
    const retry = window.setTimeout(loadVoices, 350);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      window.clearTimeout(retry);
    };
  }, [isSupported, onVoiceAutoSelect]);

  // Reset position when document text changes
  useEffect(() => {
    runTokenRef.current += 1;
    clearTimers();
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setStatus('idle');
    setCurrentSentenceIndex(0);
    setCurrentWordIndex(-1);
    setError(null);
  }, [text, clearTimers, isSupported]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      clearTimers();
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [clearTimers, isSupported]);

  const speakSentence = useCallback(
    (index: number, token: number) => {
      if (!isSupported) {
        setError('Your browser does not support Web Speech synthesis. Try Chrome, Edge, or Safari.');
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
      setPreviewingVoiceURI(null);
      setError(null);

      const sentence = list[index];
      const activeSettings = settingsRef.current;
      const utterance = new SpeechSynthesisUtterance(sentence.text);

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

      // Fallback highlighter for voices that don't emit word boundary events (e.g. some Google cloud voices)
      const wordCount = Math.max(1, sentence.words.length);
      const msPerWord = Math.max(95, Math.round((60000 / (160 * utterance.rate))));
      let fallbackIdx = 0;

      const startFallback = window.setTimeout(() => {
        if (runTokenRef.current !== token || boundarySeenRef.current || statusRef.current !== 'playing') {
          return;
        }
        fallbackTimerRef.current = window.setInterval(() => {
          if (runTokenRef.current !== token || boundarySeenRef.current || statusRef.current !== 'playing') {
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
        if (runTokenRef.current !== token) return;
        if (statusRef.current !== 'playing') return;

        const nextIdx = index + 1;
        if (nextIdx < sentencesRef.current.length) {
          const delay = Math.max(0, settingsRef.current.pauseBetweenSentencesMs);
          sentenceDelayTimerRef.current = window.setTimeout(() => {
            if (runTokenRef.current === token && statusRef.current === 'playing') {
              speakSentence(nextIdx, token);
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
        // 'interrupted' and 'canceled' happen normally on skip/stop/rate change
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        setError(`Playback paused (${event.error}). Try selecting a different local voice.`);
        setStatus('idle');
      };

      window.speechSynthesis.speak(utterance);
    },
    [clearTimers, isSupported]
  );

  const playFromSentence = useCallback(
    (index: number) => {
      if (!isSupported) {
        setError('Your browser does not support Web Speech synthesis.');
        return;
      }
      if (sentencesRef.current.length === 0) return;
      const clamped = Math.max(0, Math.min(index, sentencesRef.current.length - 1));
      runTokenRef.current += 1;
      const token = runTokenRef.current;
      clearTimers();
      window.speechSynthesis.cancel();
      // Small delay prevents Chrome dropping the utterance immediately after cancel()
      window.setTimeout(() => {
        if (runTokenRef.current === token) {
          speakSentence(clamped, token);
        }
      }, 25);
    },
    [clearTimers, isSupported, speakSentence]
  );

  const togglePlayPause = useCallback(() => {
    if (!isSupported) {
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
      // If Chrome dropped paused state internally, restart current sentence smoothly
      window.setTimeout(() => {
        if (statusRef.current === 'playing' && !window.speechSynthesis.speaking) {
          playFromSentence(sentenceIndexRef.current);
        }
      }, 150);
      return;
    }

    playFromSentence(sentenceIndexRef.current);
  }, [clearTimers, isSupported, playFromSentence]);

  const stop = useCallback(() => {
    runTokenRef.current += 1;
    clearTimers();
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setPreviewingVoiceURI(null);
    setStatus('idle');
    setCurrentSentenceIndex(0);
    setCurrentWordIndex(-1);
  }, [clearTimers, isSupported]);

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

  // Smooth live restart when rate, pitch, or voice changes while playing
  const restartIfPlaying = useCallback(() => {
    if (statusRef.current === 'playing') {
      playFromSentence(sentenceIndexRef.current);
    }
  }, [playFromSentence]);

  const previewVoice = useCallback(
    (voiceURI: string, sampleText?: string) => {
      if (!isSupported) return;
      const target = voicesRef.current.find((v) => v.voice.voiceURI === voiceURI);
      if (!target) return;

      runTokenRef.current += 1;
      clearTimers();
      window.speechSynthesis.cancel();
      setStatus('idle');
      setCurrentWordIndex(-1);
      setPreviewingVoiceURI(voiceURI);

      const line =
        sampleText?.trim() ||
        `Hello, I am ${target.cleanName}. Reading at ${settingsRef.current.rate.toFixed(2).replace(/\.00$/, '')} times normal speed with natural pacing and clear pauses.`;

      const utterance = new SpeechSynthesisUtterance(line);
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
    [clearTimers, isSupported]
  );

  const stopPreview = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setPreviewingVoiceURI(null);
  }, [isSupported]);

  return {
    isSupported,
    voices,
    sentences,
    status,
    currentSentenceIndex,
    currentWordIndex,
    error,
    previewingVoiceURI,
    togglePlayPause,
    playFromSentence,
    stop,
    skipNext,
    skipPrev,
    restartIfPlaying,
    previewVoice,
    stopPreview,
  };
}
