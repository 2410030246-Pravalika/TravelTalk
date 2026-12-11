import {
  AlertCircle,
  ArrowLeftRight,
  Loader2,
  Mic,
  MicOff,
  Square,
  Trash2,
} from '../components/icons.tsx';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { speakText, stopSpeaking } from '../lib/speech.ts';
import { getLanguageByName } from '../shared/languages.ts';

interface ConversationTurn {
  id: string;
  speaker: 'you' | 'them';
  sourceLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  transliteration: string;
  timestamp: string;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [subIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoicePage() {
  const { user } = useAuth();

  const [yourLang, setYourLang] = useState(user?.preferredSourceLang || 'English');
  const [theirLang, setTheirLang] = useState(user?.preferredTargetLang || 'English');
  const [activeTurn, setActiveTurn] = useState<'you' | 'them'>('you');

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [latestOutput, setLatestOutput] = useState<{
    speaker: 'you' | 'them';
    original: string;
    translated: string;
    transliteration: string;
    sourceLang: string;
    targetLang: string;
  } | null>(null);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [error, setError] = useState('');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef('');
  const stopTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (stopTimeoutRef.current) {
        window.clearTimeout(stopTimeoutRef.current);
      }
      immediateCleanup();
      stopSpeaking();
    };
  }, []);

  const releaseMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const immediateCleanup = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    releaseMediaStream();
  };

  const translateAndRecordTurn = async (spokenText: string, speaker: 'you' | 'them') => {
    const clean = spokenText.trim();
    if (!clean) {
      setError('No speech was captured. Please try speaking again clearly.');
      return;
    }

    const src = speaker === 'you' ? yourLang : theirLang;
    const tgt = speaker === 'you' ? theirLang : yourLang;

    setProcessing(true);
    setError('');
    try {
      const res = await apiFetch<{
        translatedText: string;
        transliteration: string;
      }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: clean,
          sourceLang: src,
          targetLang: tgt,
          mode: 'voice',
        }),
      });

      setLatestOutput({
        speaker,
        original: clean,
        translated: res.translatedText,
        transliteration: res.transliteration || '',
        sourceLang: src,
        targetLang: tgt,
      });

      const turnId = `${Date.now()}`;
      setTurns((prev) => [
        {
          id: turnId,
          speaker,
          sourceLang: src,
          targetLang: tgt,
          originalText: clean,
          translatedText: res.translatedText,
          transliteration: res.transliteration || '',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ]);

      if (user?.voiceAutoPlay !== false) {
        await speakText({
          text: res.translatedText,
          language: tgt,
          rate: user?.voiceRate || 1.0,
          playbackKey: speaker === 'them' ? 'voice-latest-you' : 'voice-latest-them',
        }).catch((err) => {
          setError(err instanceof Error ? err.message : 'Unable to play translated audio.');
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to translate voice input.');
    } finally {
      setProcessing(false);
    }
  };

  const startListening = async (speaker: 'you' | 'them') => {
    setError('');
    stopSpeaking();
    setActiveTurn(speaker);
    setLiveTranscript('');
    finalTranscriptRef.current = '';

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError(
        'Microphone access is not available in this browser or context. Please use a modern browser over HTTPS.'
      );
      return;
    }

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
    } catch (err: unknown) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Please enable microphone access in your browser settings.'
          : 'Unable to access your microphone. Please check that a microphone is connected.';
      setError(msg);
      return;
    }

    const spokenLang = speaker === 'you' ? yourLang : theirLang;
    const bcp47 = getLanguageByName(spokenLang)?.bcp47 || 'en-US';

    if (typeof MediaRecorder !== 'undefined') {
      try {
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        recorder.onstop = async () => {
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          releaseMediaStream();

          const capturedByWebSpeech = finalTranscriptRef.current.trim();
          if (capturedByWebSpeech) {
            await translateAndRecordTurn(capturedByWebSpeech, speaker);
            return;
          }

          if (blob.size < 400) {
            setError('No clear speech was detected. Please speak for at least one second.');
            return;
          }

          setProcessing(true);
          try {
            const form = new FormData();
            form.append('audio', blob, 'voice.webm');
            form.append('language', spokenLang);
            const tr = await apiFetch<{ transcript: string }>('/api/voice/transcribe', {
              method: 'POST',
              body: form,
            });
            setLiveTranscript(tr.transcript);
            await translateAndRecordTurn(tr.transcript, speaker);
          } catch (err: unknown) {
            setError(
              err instanceof Error
                ? err.message
                : 'Speech recognition is unavailable and audio transcription failed.'
            );
          } finally {
            setProcessing(false);
          }
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      } catch {
        // MediaRecorder unsupported; rely on Web Speech API
      }
    } else if (!SpeechRecCtor) {
      releaseMediaStream();
      setError('Speech recognition and audio recording are not supported by this browser.');
      return;
    }

    if (SpeechRecCtor) {
      try {
        const recognition = new SpeechRecCtor();
        recognition.lang = bcp47;
        recognition.interimResults = true;
        recognition.continuous = true;

        recognition.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript + ' ';
          }
          finalTranscriptRef.current = combined.trim();
          setLiveTranscript(combined.trim());
        };

        recognition.onerror = (ev) => {
          if (ev.error === 'not-allowed') {
            setError('Microphone permission was denied for speech recognition.');
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // Fallback handled by MediaRecorder
      }
    }

    setListening(true);
  };

  const stopListening = () => {
    setListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    // Give Web Speech API 250ms to deliver any final buffered result before stopping MediaRecorder
    stopTimeoutRef.current = window.setTimeout(() => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          releaseMediaStream();
        }
      } else {
        releaseMediaStream();
        const text = finalTranscriptRef.current.trim();
        if (text) {
          translateAndRecordTurn(text, activeTurn);
        } else {
          setError('No speech was captured. Please try speaking again.');
        }
      }
    }, 250);
  };

  const handleSwapLanguages = () => {
    setYourLang(theirLang);
    setTheirLang(yourLang);
  };

  return (
    <AppShell
      title="Voice Conversation"
      subtitle="Take turns speaking in two languages so travelers and local hosts understand each other naturally."
      action={
        turns.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setTurns([]);
              setLatestOutput(null);
              setLiveTranscript('');
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#173F35]/20 bg-white px-4 py-2 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/40"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear conversation</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Language Pair Header */}
        <div className="rounded-3xl bg-white border border-[#173F35]/10 p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
          <LanguageSelect
            id="voice-your-lang"
            label="You speak & understand"
            value={yourLang}
            onChange={setYourLang}
            className="flex-1"
          />

          <button
            type="button"
            onClick={handleSwapLanguages}
            disabled={listening || processing}
            aria-label="Switch conversation languages"
            className="self-center h-10 w-10 rounded-full border border-[#173F35]/15 bg-[#F7F5EF] flex items-center justify-center text-[#173F35] hover:bg-[#DCE8DF]/60 disabled:opacity-50 shrink-0"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          <LanguageSelect
            id="voice-their-lang"
            label="They speak & understand"
            value={theirLang}
            onChange={setTheirLang}
            className="flex-1"
          />
        </div>

        {/* Two-sided Conversation Stage */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Side 1: Your side */}
          <section className="rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-8 flex flex-col justify-between min-h-[290px]">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide text-[#D88966]">
                  You · {yourLang}
                </span>
                {listening && activeTurn === 'you' && (
                  <span className="text-xs font-medium text-[#173F35]">Listening...</span>
                )}
              </div>

              <div className="mt-5 min-h-[110px]">
                {listening && activeTurn === 'you' ? (
                  <p className="text-lg text-[#102D27] leading-relaxed">
                    {liveTranscript || `Speak clearly in ${yourLang}...`}
                  </p>
                ) : processing && activeTurn === 'them' ? (
                  <div className="flex items-center gap-2.5 text-sm text-[#777B78]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#173F35]" aria-hidden="true" />
                    <span>Translating reply into {yourLang}...</span>
                  </div>
                ) : latestOutput?.speaker === 'them' ? (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[#777B78]">
                      Translated reply in {yourLang}:
                    </p>
                    <p className="text-xl sm:text-2xl font-medium text-[#173F35] leading-snug">
                      {latestOutput.translated}
                    </p>
                    {latestOutput.transliteration && (
                      <p className="text-xs text-[#777B78]">
                        Pronunciation: {latestOutput.transliteration}
                      </p>
                    )}
                  </div>
                ) : latestOutput?.speaker === 'you' ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#777B78]">You said:</p>
                    <p className="text-lg text-[#102D27] leading-relaxed">
                      {latestOutput.original}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-[#777B78]">
                    Tap Speak to talk in {yourLang}. Replies from the other speaker will appear
                    translated here in {yourLang}.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-[#173F35]/10 flex flex-wrap items-center gap-3">
              {latestOutput?.speaker === 'them' && !listening && (
                <AudioPlayButton
                  text={latestOutput.translated}
                  language={latestOutput.targetLang}
                  rate={user?.voiceRate || 1.0}
                  playbackKey="voice-latest-you"
                  idleLabel="Play"
                  variant="soft-light"
                  onError={setError}
                  className="min-h-[48px] px-5 py-2.5 text-sm font-semibold"
                />
              )}

              {listening && activeTurn === 'you' ? (
                <button
                  type="button"
                  onClick={stopListening}
                  className="flex-1 min-h-[48px] rounded-full bg-[#D88966] px-6 py-3 text-sm font-semibold text-white hover:opacity-90 flex items-center justify-center gap-2"
                >
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Stop & Translate</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={listening || processing}
                  onClick={() => startListening('you')}
                  className="flex-1 min-h-[48px] rounded-full bg-[#102D27] px-6 py-3 text-sm font-semibold text-white hover:bg-[#173F35] disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Speak ({yourLang})</span>
                </button>
              )}
            </div>
          </section>

          {/* Side 2: Local speaker side */}
          <section className="rounded-3xl bg-[#173F35] text-[#F7F5EF] p-6 sm:p-8 flex flex-col justify-between min-h-[290px]">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide text-[#DCE8DF]">
                  They understand · {theirLang}
                </span>
                {listening && activeTurn === 'them' && (
                  <span className="text-xs font-medium text-[#D88966]">Listening to reply...</span>
                )}
              </div>

              <div className="mt-5 min-h-[110px]">
                {processing && activeTurn === 'you' ? (
                  <div className="flex items-center gap-2.5 text-sm text-[#DCE8DF]">
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>Translating into {theirLang}...</span>
                  </div>
                ) : listening && activeTurn === 'them' ? (
                  <p className="text-lg text-white leading-relaxed">
                    {liveTranscript || `Listening in ${theirLang}...`}
                  </p>
                ) : latestOutput?.speaker === 'you' ? (
                  <div className="space-y-3">
                    <p className="text-xl sm:text-2xl font-medium text-white leading-snug">
                      {latestOutput.translated}
                    </p>
                    {latestOutput.transliteration && (
                      <p className="text-xs text-[#DCE8DF]/80">
                        Pronunciation: {latestOutput.transliteration}
                      </p>
                    )}
                  </div>
                ) : latestOutput?.speaker === 'them' ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#DCE8DF]/75">
                      They said ({theirLang}):
                    </p>
                    <p className="text-lg text-white leading-relaxed">{latestOutput.original}</p>
                  </div>
                ) : (
                  <p className="text-sm text-[#DCE8DF]/75">
                    Translated speech will appear and play here. Tap &ldquo;They Reply&rdquo; to
                    let the other person respond in {theirLang}.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center gap-3">
              {latestOutput?.speaker === 'you' && !listening && (
                <AudioPlayButton
                  text={latestOutput.translated}
                  language={latestOutput.targetLang}
                  rate={user?.voiceRate || 1.0}
                  playbackKey="voice-latest-them"
                  idleLabel="Play speech"
                  variant="solid-white"
                  onError={setError}
                  className="min-h-[46px] px-5 py-2.5 text-sm font-semibold"
                />
              )}

              {listening && activeTurn === 'them' ? (
                <button
                  type="button"
                  onClick={stopListening}
                  className="flex-1 min-h-[46px] rounded-full bg-[#D88966] px-5 py-2.5 text-sm font-semibold text-white flex items-center justify-center gap-2"
                >
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>Stop & Translate Reply</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={listening || processing}
                  onClick={() => startListening('them')}
                  className="flex-1 min-h-[46px] rounded-full border border-[#DCE8DF]/35 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>They Reply ({theirLang})</span>
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Conversation History */}
        <section className="rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-8">
          <h2
            className="text-lg font-semibold text-[#102D27] pb-4 border-b border-[#173F35]/10"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Conversation Log
          </h2>

          {turns.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#777B78]">
              Your turn-by-turn voice conversation will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[#173F35]/10">
              {turns.map((turn) => (
                <li
                  key={turn.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs text-[#777B78] tabular-nums">
                      {turn.speaker === 'you' ? 'You' : 'Local speaker'} · {turn.sourceLang} →{' '}
                      {turn.targetLang} · {turn.timestamp}
                    </p>
                    <p className="text-sm text-[#102D27]">{turn.originalText}</p>
                    <p className="text-base font-medium text-[#173F35]">{turn.translatedText}</p>
                    {turn.transliteration && (
                      <p className="text-xs text-[#777B78]">{turn.transliteration}</p>
                    )}
                  </div>

                  <AudioPlayButton
                    text={turn.translatedText}
                    language={turn.targetLang}
                    rate={user?.voiceRate || 1.0}
                    playbackKey={`voice-log-${turn.id}`}
                    idleLabel="Play"
                    variant="outline"
                    onError={setError}
                    className="shrink-0 self-start sm:self-center px-3.5 py-2"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
