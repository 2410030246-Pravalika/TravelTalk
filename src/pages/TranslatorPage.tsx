import {
  AlertCircle,
  ArrowLeftRight,
  Bookmark,
  Check,
  Copy,
  Loader2,
  X,
} from '../components/icons.tsx';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { stopSpeaking } from '../lib/speech.ts';

const MAX_CHARS = 3000;

export function TranslatorPage() {
  const { user } = useAuth();
  const location = useLocation();
  const routeState = location.state as {
    initialText?: string;
    initialSourceLang?: string;
    initialTargetLang?: string;
  } | null;

  const [sourceLang, setSourceLang] = useState(
    routeState?.initialSourceLang || user?.preferredSourceLang || 'English'
  );
  const [targetLang, setTargetLang] = useState(
    routeState?.initialTargetLang || user?.preferredTargetLang || 'English'
  );
  const [inputText, setInputText] = useState(routeState?.initialText || '');

  const [translatedText, setTranslatedText] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState('');
  const [transliteration, setTransliteration] = useState('');
  const [culturalTip, setCulturalTip] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const translationRequestRef = useRef<AbortController | null>(null);

  const cancelPendingTranslation = () => {
    translationRequestRef.current?.abort();
    translationRequestRef.current = null;
    setLoading(false);
  };

  const clearTranslationResult = () => {
    setTranslatedText('');
    setDetectedLanguage('');
    setTransliteration('');
    setCulturalTip('');
    setError('');
    setSaved(false);
  };

  useEffect(() => {
    return () => {
      translationRequestRef.current?.abort();
      translationRequestRef.current = null;
      stopSpeaking();
    };
  }, []);

  const handleSwap = () => {
    cancelPendingTranslation();
    setError('');
    if (sourceLang === 'Auto-detect') {
      if (detectedLanguage && detectedLanguage !== targetLang) {
        setSourceLang(targetLang);
        setTargetLang(detectedLanguage);
      } else {
        setSourceLang(targetLang);
        setTargetLang('English');
      }
    } else {
      const prevSource = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSource);
    }

    if (translatedText) {
      setInputText(translatedText);
      setTranslatedText(inputText);
      setTransliteration('');
      setCulturalTip('');
      setSaved(false);
    }
  };

  const handleClear = () => {
    cancelPendingTranslation();
    setInputText('');
    clearTranslationResult();
    stopSpeaking();
  };

  const handleLanguageChange = (language: string, isSource: boolean) => {
    cancelPendingTranslation();
    if (isSource) setSourceLang(language);
    else setTargetLang(language);
    clearTranslationResult();
  };

  const runTranslation = async () => {
    setError('');
    setSaved(false);
    const trimmed = inputText.trim();
    if (!trimmed) {
      setError('Please enter text to translate.');
      return;
    }

    translationRequestRef.current?.abort();
    const request = new AbortController();
    translationRequestRef.current = request;
    setLoading(true);
    try {
      const res = await apiFetch<{
        translatedText: string;
        detectedLanguage: string;
        transliteration: string;
        culturalTip: string;
      }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: trimmed,
          sourceLang,
          targetLang,
          mode: 'quick',
        }),
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      setTranslatedText(res.translatedText);
      setDetectedLanguage(res.detectedLanguage);
      setTransliteration(res.transliteration);
      setCulturalTip(res.culturalTip);
    } catch (err: unknown) {
      if (request.signal.aborted) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete translation right now. Please check your connection.'
      );
    } finally {
      if (translationRequestRef.current === request) {
        translationRequestRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!loading) {
        runTranslation();
      }
    }
  };

  const handleCopy = async () => {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy to clipboard.');
    }
  };

  const handleSave = async () => {
    if (!translatedText || !inputText.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      await apiFetch('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          originalText: inputText.trim(),
          translatedText,
          sourceLang: sourceLang === 'Auto-detect' ? detectedLanguage || 'Detected' : sourceLang,
          targetLang,
          transliteration,
          category: 'Text Translator',
        }),
      });
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save translation.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Text Translator"
      subtitle="Natural, context-aware travel translation across Indian regional and global languages."
    >
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2.5"
          >
            <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Two-panel translator */}
        <div className="rounded-3xl bg-white border border-[#173F35]/10 overflow-hidden">
          {/* Language Bar */}
          <div className="p-4 sm:px-6 border-b border-[#173F35]/10 bg-[#F7F5EF]/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex-1">
              <LanguageSelect
                id="translator-source"
                value={sourceLang}
                onChange={(language) => handleLanguageChange(language, true)}
                includeAutoDetect
              />
            </div>

            <button
              type="button"
              onClick={handleSwap}
              className="self-center h-10 w-10 rounded-full border border-[#173F35]/15 bg-white flex items-center justify-center text-[#173F35] hover:bg-[#DCE8DF]/50 transition-colors shrink-0"
              aria-label="Swap source and target languages"
              title="Swap languages"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <div className="flex-1">
              <LanguageSelect
                id="translator-target"
                value={targetLang}
                onChange={(language) => handleLanguageChange(language, false)}
              />
            </div>
          </div>

          {/* Panels */}
          <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#173F35]/10">
            {/* LEFT: Input */}
            <div className="p-5 sm:p-6 flex flex-col justify-between min-h-[280px]">
              <div className="flex-1 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#777B78]">
                    {sourceLang === 'Auto-detect' && detectedLanguage
                      ? `Detected: ${detectedLanguage}`
                      : sourceLang}
                  </span>
                  {inputText && (
                    <button
                      type="button"
                      onClick={handleClear}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#777B78] hover:text-[#102D27]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                <label htmlFor="source-textarea" className="sr-only">
                  Text to translate
                </label>
                <textarea
                  id="source-textarea"
                  value={inputText}
                  onChange={(e) => {
                    if (e.target.value.length <= MAX_CHARS) {
                      cancelPendingTranslation();
                      setInputText(e.target.value);
                      clearTranslationResult();
                    }
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Type or paste what you want to say... (Press Enter to translate, Shift+Enter for new line)"
                  className="flex-1 w-full resize-none bg-transparent text-base sm:text-lg text-[#102D27] placeholder:text-[#777B78]/65 focus:outline-none leading-relaxed min-h-[165px]"
                />
              </div>

              <div className="pt-4 mt-4 border-t border-[#173F35]/8 flex items-center justify-between gap-4">
                <span className="text-xs text-[#777B78] tabular-nums">
                  {inputText.length} / {MAX_CHARS}
                </span>

                <button
                  type="button"
                  onClick={runTranslation}
                  disabled={loading || !inputText.trim()}
                  className="rounded-full bg-[#102D27] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173F35] disabled:opacity-50 transition-colors inline-flex items-center gap-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Translating...</span>
                    </>
                  ) : (
                    <span>Translate</span>
                  )}
                </button>
              </div>
            </div>

            {/* RIGHT: Output */}
            <div className="p-5 sm:p-6 flex flex-col justify-between min-h-[280px] bg-[#F7F5EF]/35">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#173F35]">{targetLang}</span>
                </div>

                {loading ? (
                  <div className="py-12 flex flex-col items-center justify-center text-[#777B78] gap-2">
                    <Loader2 className="h-5 w-5 animate-spin text-[#173F35]" aria-hidden="true" />
                    <span className="text-sm">Translating into {targetLang}...</span>
                  </div>
                ) : translatedText ? (
                  <div className="space-y-4">
                    <p className="text-lg sm:text-xl font-medium text-[#102D27] leading-relaxed whitespace-pre-wrap">
                      {translatedText}
                    </p>
                    {transliteration && (
                      <div className="pt-3 border-t border-[#173F35]/10">
                        <p className="text-xs font-medium text-[#777B78]">Pronunciation</p>
                        <p className="mt-1 text-sm text-[#173F35]">{transliteration}</p>
                      </div>
                    )}
                    {culturalTip && (
                      <div className="rounded-2xl bg-[#DCE8DF]/45 px-4 py-3 text-xs text-[#102D27]/85 leading-relaxed">
                        <span className="font-semibold">Travel note:</span> {culturalTip}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="py-10 text-sm text-[#777B78]">
                    Your translation will appear here.
                  </p>
                )}
              </div>

              <div className="pt-4 mt-4 border-t border-[#173F35]/8 flex flex-wrap items-center gap-2">
                <AudioPlayButton
                  text={translatedText}
                  language={targetLang}
                  rate={user?.voiceRate || 1.0}
                  playbackKey="translator-output"
                  idleLabel="Listen"
                  variant="outline"
                  onError={setError}
                  className="px-4 py-2"
                />

                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!translatedText}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#173F35]/15 bg-white px-4 py-2 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50 disabled:opacity-40 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#173F35]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!translatedText || saving}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#173F35]/15 bg-white px-4 py-2 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50 disabled:opacity-40 transition-colors"
                >
                  {saved ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#173F35]" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
