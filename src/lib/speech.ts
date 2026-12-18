import { useSyncExternalStore } from 'react';
import { getLanguageByName } from '../shared/languages.ts';
import { apiFetch } from './api.ts';

export type PlaybackStatus = 'idle' | 'loading' | 'playing';

export interface PlaybackSnapshot {
  key: string | null;
  status: PlaybackStatus;
}

let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let playbackSeq = 0;
let snapshot: PlaybackSnapshot = { key: null, status: 'idle' };
const listeners = new Set<() => void>();

function emitSnapshot(next: PlaybackSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PlaybackSnapshot {
  return snapshot;
}

export function useSpeechPlayback(): PlaybackSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function releaseActiveAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
}

export function stopSpeaking() {
  playbackSeq += 1;
  releaseActiveAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (snapshot.status !== 'idle' || snapshot.key !== null) {
    emitSnapshot({ key: null, status: 'idle' });
  }
}

function base64ToAudioUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

async function getVoicesReady(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return existing;

  return new Promise((resolve) => {
    let timer: number;
    const onChanged = () => {
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', onChanged);
      resolve(window.speechSynthesis.getVoices());
    };
    timer = window.setTimeout(() => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onChanged);
      resolve(window.speechSynthesis.getVoices());
    }, 450);
    window.speechSynthesis.addEventListener?.('voiceschanged', onChanged);
  });
}

function speakWithBrowserSynthesis(
  text: string,
  language: string,
  rate: number,
  seq: number,
  playbackKey: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Speech playback is not supported in this browser.'));
      return;
    }

    void getVoicesReady().then((voices) => {
      if (playbackSeq !== seq) {
        resolve();
        return;
      }

      const langObj = getLanguageByName(language);
      const bcp47 = langObj?.bcp47 || 'en-US';
      const langPrefix = (langObj?.code || 'en').toLowerCase();

      const exact = voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase());
      const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      const matchedVoice = exact || prefix;

      // Never pass non-English script to an English-only browser voice
      if (!matchedVoice && langPrefix !== 'en') {
        reject(
          new Error(
            `No ${language} voice is installed on this device, and cloud audio is temporarily unavailable.`
          )
        );
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = bcp47;
      utterance.rate = Math.min(1.5, Math.max(0.6, rate));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onstart = () => {
        if (playbackSeq === seq) {
          emitSnapshot({ key: playbackKey, status: 'playing' });
        }
      };
      utterance.onend = () => {
        if (playbackSeq === seq) {
          emitSnapshot({ key: null, status: 'idle' });
        }
        resolve();
      };
      utterance.onerror = () => {
        if (playbackSeq === seq) {
          emitSnapshot({ key: null, status: 'idle' });
        }
        reject(new Error('Browser speech synthesis failed.'));
      };

      window.speechSynthesis.cancel();
      if (playbackSeq === seq) {
        emitSnapshot({ key: playbackKey, status: 'playing' });
      }
      window.speechSynthesis.speak(utterance);
    });
  });
}

export async function speakText(params: {
  text?: string | null;
  language?: string;
  rate?: number;
  playbackKey?: string;
}): Promise<void> {
  const safeText = typeof params?.text === 'string' ? params.text.trim() : '';
  if (!safeText) return;

  const language = params?.language || 'English';
  const rate = params?.rate ?? 1.0;
  const playbackKey = params?.playbackKey || '__global__';

  stopSpeaking();
  const seq = ++playbackSeq;
  emitSnapshot({ key: playbackKey, status: 'loading' });

  try {
    await speakWithBrowserSynthesis(safeText, language, rate, seq, playbackKey);
    return;
  } catch {
    if (playbackSeq !== seq) return;
    emitSnapshot({ key: playbackKey, status: 'loading' });
  }

  try {
    const res = await apiFetch<{ audioBase64: string; mimeType: string }>('/api/tts', {
      method: 'POST',
      body: JSON.stringify({ text: safeText.slice(0, 1000), language }),
    });

    if (playbackSeq !== seq) return;

    const objectUrl = base64ToAudioUrl(res.audioBase64, res.mimeType);
    activeObjectUrl = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const audio = new Audio(objectUrl);
      audio.playbackRate = Math.min(1.5, Math.max(0.6, rate));
      activeAudio = audio;
      audio.onplaying = () => {
        if (playbackSeq === seq) {
          emitSnapshot({ key: playbackKey, status: 'playing' });
        }
      };
      audio.onended = () => {
        if (activeAudio === audio) {
          releaseActiveAudio();
        }
        if (playbackSeq === seq) {
          emitSnapshot({ key: null, status: 'idle' });
        }
        resolve();
      };
      audio.onerror = () => {
        if (activeAudio === audio) {
          releaseActiveAudio();
        }
        if (playbackSeq === seq) {
          emitSnapshot({ key: null, status: 'idle' });
        }
        reject(new Error('Audio playback failed.'));
      };
      emitSnapshot({ key: playbackKey, status: 'playing' });
      audio.play().catch((err) => {
        if (activeAudio === audio) {
          releaseActiveAudio();
        }
        if (playbackSeq === seq) {
          emitSnapshot({ key: null, status: 'idle' });
        }
        reject(err);
      });
    });
  } catch (err) {
    if (playbackSeq !== seq) return;
    if (playbackSeq === seq) {
      emitSnapshot({ key: null, status: 'idle' });
    }
    throw err;
  }
}
