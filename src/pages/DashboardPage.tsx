import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Languages,
  Loader2,
  Mic,
  Trash2,
} from '../components/icons.tsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { ScenicImage } from '../components/ScenicImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { stopSpeaking } from '../lib/speech.ts';
import { PHRASE_CATEGORIES } from '../shared/languages.ts';

const BANNER_IMG = '/src/assets/images/dashboard_scenic_banner_1796040854540.jpg';

interface HistoryItem {
  id: number;
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  transliteration: string;
  mode: string;
  createdAt: string;
}

interface SavedItem {
  id: number;
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  category: string;
  createdAt: string;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function isLongEntry(item: HistoryItem): boolean {
  return (
    item.originalText.length > 52 ||
    item.translatedText.length > 52 ||
    item.originalText.includes('\n') ||
    item.translatedText.includes('\n') ||
    Boolean(item.transliteration)
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const firstName = user?.fullName?.split(' ')[0] || 'Traveler';

  const [recentTranslations, setRecentTranslations] = useState<HistoryItem[]>([]);
  const [savedPreview, setSavedPreview] = useState<SavedItem[]>([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const [loadingSummary, setLoadingSummary] = useState(true);

  const [expandedRecentIds, setExpandedRecentIds] = useState<Set<number>>(new Set());
  const [deletingSavedId, setDeletingSavedId] = useState<number | null>(null);
  const [listError, setListError] = useState('');

  // Quick translator widget state
  const [quickText, setQuickText] = useState('');
  const [sourceLang, setSourceLang] = useState(user?.preferredSourceLang || 'English');
  const [targetLang, setTargetLang] = useState(user?.preferredTargetLang || 'English');
  const [quickResult, setQuickResult] = useState<{
    translatedText: string;
    transliteration: string;
  } | null>(null);
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [quickSaved, setQuickSaved] = useState(false);
  const quickRequestRef = useRef<AbortController | null>(null);

  const refreshSummary = useCallback(async () => {
    try {
      const data = await apiFetch<{
        recentTranslations: HistoryItem[];
        savedPreview: SavedItem[];
        historyCount: number;
        savedCount: number;
      }>('/api/dashboard/summary');
      setRecentTranslations(data.recentTranslations.slice(0, 5));
      setSavedPreview(data.savedPreview);
      setHistoryCount(data.historyCount);
      setSavedCount(data.savedCount);
    } catch {
      // Keep dashboard resilient if summary refresh fails transiently
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{
      recentTranslations: HistoryItem[];
      savedPreview: SavedItem[];
      historyCount: number;
      savedCount: number;
    }>('/api/dashboard/summary')
      .then((data) => {
        if (!active) return;
        setRecentTranslations(data.recentTranslations.slice(0, 5));
        setSavedPreview(data.savedPreview);
        setHistoryCount(data.historyCount);
        setSavedCount(data.savedCount);
      })
      .catch(() => {
        // Keep dashboard resilient if summary fails transiently
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
      quickRequestRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const toggleExpandRecent = (id: number) => {
    setExpandedRecentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDeleteSavedPreview = async (id: number) => {
    if (deletingSavedId === id) return;
    setListError('');
    setDeletingSavedId(id);
    try {
      await apiFetch(`/api/saved/${id}`, { method: 'DELETE' });
      setSavedPreview((prev) => prev.filter((item) => item.id !== id));
      setSavedCount((c) => Math.max(0, c - 1));
      void refreshSummary();
    } catch (err: unknown) {
      setListError(err instanceof Error ? err.message : 'Unable to remove saved phrase.');
    } finally {
      setDeletingSavedId(null);
    }
  };

  const translateQuick = async (text: string, source: string, target: string) => {
    setQuickError('');
    setQuickSaved(false);
    setQuickResult(null);
    if (!text.trim()) {
      setQuickError('Enter a short phrase to translate.');
      return;
    }
    quickRequestRef.current?.abort();
    const request = new AbortController();
    quickRequestRef.current = request;
    setQuickLoading(true);
    try {
      const res = await apiFetch<{
        id: number | null;
        originalText: string;
        translatedText: string;
        sourceLang: string;
        targetLang: string;
        transliteration: string;
        createdAt: string;
      }>('/api/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: text.trim(),
          sourceLang: source,
          targetLang: target,
          mode: 'quick',
        }),
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (!res.translatedText) {
        throw new Error('Translation returned an empty response. Please try again.');
      }
      setQuickResult({
        translatedText: res.translatedText,
        transliteration: res.transliteration || '',
      });
      setRecentTranslations((prev) => [
        {
          id: res.id || Date.now(),
          originalText: res.originalText || text.trim(),
          translatedText: res.translatedText,
          sourceLang: res.sourceLang || source,
          targetLang: res.targetLang || target,
          transliteration: res.transliteration || '',
          mode: 'text',
          createdAt: res.createdAt || new Date().toISOString(),
        },
        ...prev.slice(0, 4),
      ]);
      setHistoryCount((c) => c + 1);
    } catch (err: unknown) {
      if (request.signal.aborted) return;
      setQuickError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      if (quickRequestRef.current === request) {
        quickRequestRef.current = null;
        setQuickLoading(false);
      }
    }
  };

  const handleQuickTranslate = (e: React.FormEvent) => {
    e.preventDefault();
    void translateQuick(quickText.trim(), sourceLang, targetLang);
  };

  const handleQuickLanguageChange = (language: string, isSource: boolean) => {
    const nextSource = isSource ? language : sourceLang;
    const nextTarget = isSource ? targetLang : language;
    if (isSource) setSourceLang(language);
    else setTargetLang(language);
    setQuickResult(null);
    setQuickError('');
    setQuickSaved(false);
    if (quickText.trim()) void translateQuick(quickText.trim(), nextSource, nextTarget);
  };

  const handleQuickTextChange = (text: string) => {
    setQuickText(text);
    setQuickResult(null);
    setQuickError('');
    setQuickSaved(false);
    quickRequestRef.current?.abort();
    quickRequestRef.current = null;
    setQuickLoading(false);
  };

  const handleSaveQuick = async () => {
    if (!quickResult) return;
    try {
      await apiFetch('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          originalText: quickText.trim(),
          translatedText: quickResult.translatedText,
          sourceLang,
          targetLang,
          transliteration: quickResult.transliteration,
          category: 'Quick Translation',
        }),
      });
      setQuickSaved(true);
      void refreshSummary();
    } catch (err: unknown) {
      setQuickError(err instanceof Error ? err.message : 'Unable to save translation.');
    }
  };

  const visibleRecent = recentTranslations.slice(0, 5);

  return (
    <AppShell
      title={`${getTimeGreeting()}, ${firstName}`}
      subtitle="Where will your next conversation take you?"
    >
      <div className="space-y-8">
        {/* Scenic Greeting Banner + Quick Actions */}
        <div className="rounded-3xl overflow-hidden border border-[#173F35]/10 bg-white grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 min-h-[200px] relative">
            <ScenicImage
              src={BANNER_IMG}
              alt="Peaceful forest lake reflecting misty mountains at dawn"
              className="h-full w-full object-cover"
              fallbackLabel="Your Travel Companion"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102D27]/70 via-[#102D27]/15 to-transparent flex items-end p-6">
              <div className="text-white">
                <p className="text-xs text-[#DCE8DF] font-medium">Preferred pair</p>
                <p className="text-base font-semibold mt-0.5">
                  {user?.preferredSourceLang || 'English'} → {user?.preferredTargetLang || 'English'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <h2
                className="text-xl font-semibold text-[#102D27]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Quick Travel Tools
              </h2>
              <p className="mt-1 text-sm text-[#777B78]">
                Jump directly into live conversation, menu scanning, or essential phrases.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Link
                to="/translator"
                className="rounded-2xl bg-[#F7F5EF] border border-[#173F35]/10 p-4 hover:border-[#173F35]/30 transition-colors flex flex-col justify-between gap-3"
              >
                <Languages className="h-5 w-5 text-[#173F35]" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-semibold text-[#102D27]">
                  Translate Text
                </span>
              </Link>
              <Link
                to="/voice"
                className="rounded-2xl bg-[#F7F5EF] border border-[#173F35]/10 p-4 hover:border-[#173F35]/30 transition-colors flex flex-col justify-between gap-3"
              >
                <Mic className="h-5 w-5 text-[#D88966]" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-semibold text-[#102D27]">
                  Voice Mode
                </span>
              </Link>
              <Link
                to="/scan"
                className="rounded-2xl bg-[#F7F5EF] border border-[#173F35]/10 p-4 hover:border-[#173F35]/30 transition-colors flex flex-col justify-between gap-3"
              >
                <Camera className="h-5 w-5 text-[#173F35]" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-semibold text-[#102D27]">
                  Scan a Sign
                </span>
              </Link>
              <Link
                to="/phrases"
                className="rounded-2xl bg-[#F7F5EF] border border-[#173F35]/10 p-4 hover:border-[#173F35]/30 transition-colors flex flex-col justify-between gap-3"
              >
                <BookOpen className="h-5 w-5 text-[#173F35]" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-semibold text-[#102D27]">
                  Phrasebook
                </span>
              </Link>
            </div>
          </div>
        </div>

        {/* Quick-Access Translation Panel */}
        <section className="rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2
                className="text-xl font-semibold text-[#102D27]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Quick Translate
              </h2>
              <p className="text-xs text-[#777B78] mt-0.5">
                Need a fast phrase? Translate right here or open the full studio.
              </p>
            </div>
            <Link
              to="/translator"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173F35] hover:text-[#D88966]"
            >
              <span>Full translator</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <form onSubmit={handleQuickTranslate} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <LanguageSelect
                id="dash-source"
                label="From"
                value={sourceLang}
                onChange={(language) => handleQuickLanguageChange(language, true)}
                includeAutoDetect
              />
              <LanguageSelect
                id="dash-target"
                label="To"
                value={targetLang}
                onChange={(language) => handleQuickLanguageChange(language, false)}
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={quickText}
                onChange={(e) => handleQuickTextChange(e.target.value)}
                placeholder="Type a phrase, e.g., Where is the nearest train station?"
                className="flex-1 min-h-[46px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/50 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={quickLoading}
                className="min-h-[46px] rounded-full bg-[#102D27] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173F35] disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                {quickLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Translating...</span>
                  </>
                ) : (
                  <span>Translate</span>
                )}
              </button>
            </div>

            {quickError && (
              <p className="text-xs text-[#B85E3B]" role="alert">
                {quickError}
              </p>
            )}

            {quickResult && (
              <div className="rounded-2xl bg-[#F7F5EF] border border-[#173F35]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-lg font-medium text-[#102D27]">{quickResult.translatedText}</p>
                  {quickResult.transliteration && (
                    <p className="mt-1 text-xs text-[#777B78]">
                      Pronunciation: {quickResult.transliteration}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <AudioPlayButton
                    text={quickResult.translatedText}
                    language={targetLang}
                    rate={user?.voiceRate}
                    playbackKey="dash-quick"
                    idleLabel="Listen"
                    variant="outline"
                    onError={setQuickError}
                    className="px-3.5 py-2"
                  />
                  <button
                    type="button"
                    onClick={handleSaveQuick}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#173F35]/20 bg-white px-3.5 py-2 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50"
                  >
                    {quickSaved ? (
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
            )}
          </form>
        </section>

        {listError && (
          <p className="text-xs text-[#B85E3B]" role="alert">
            {listError}
          </p>
        )}

        {/* Recent Translations & Saved Phrases */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-7">
            <div className="flex items-center justify-between pb-4 border-b border-[#173F35]/10">
              <div>
                <h2
                  className="text-lg font-semibold text-[#102D27]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Recent Translations
                </h2>
                <p className="text-xs text-[#777B78] tabular-nums">
                  {historyCount} total recorded
                </p>
              </div>
              <Link
                to="/history"
                className="text-xs font-semibold text-[#173F35] hover:text-[#D88966]"
              >
                View all
              </Link>
            </div>

            {loadingSummary ? (
              <div className="py-10 text-center text-sm text-[#777B78]">
                Loading recent translations...
              </div>
            ) : visibleRecent.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-[#777B78]">No translations yet.</p>
                <Link
                  to="/translator"
                  className="mt-3 inline-block text-xs font-semibold text-[#173F35] underline"
                >
                  Translate your first phrase
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-[#173F35]/8">
                {visibleRecent.map((item) => {
                  const canExpand = isLongEntry(item);
                  const isExpanded = expandedRecentIds.has(item.id);
                  return (
                    <li key={item.id} className="py-4 flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#777B78]">
                          {item.sourceLang} → {item.targetLang}
                          {item.mode ? ` · ${item.mode}` : ''}
                        </p>
                        <p
                          className={`mt-1 text-sm text-[#102D27] ${
                            isExpanded ? 'whitespace-pre-wrap break-words' : 'truncate'
                          }`}
                        >
                          {item.originalText}
                        </p>
                        <p
                          className={`mt-0.5 text-sm font-medium text-[#173F35] ${
                            isExpanded ? 'whitespace-pre-wrap break-words' : 'truncate'
                          }`}
                        >
                          {item.translatedText}
                        </p>
                        {isExpanded && item.transliteration && (
                          <p className="mt-1 text-xs text-[#777B78]">
                            Pronunciation: {item.transliteration}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canExpand && (
                          <button
                            type="button"
                            onClick={() => toggleExpandRecent(item.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 rounded-full border border-[#173F35]/15 px-2.5 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#F7F5EF] whitespace-nowrap"
                          >
                            <span>{isExpanded ? 'Less' : 'View'}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>
                        )}
                        <AudioPlayButton
                          text={item.translatedText}
                          language={item.targetLang}
                          rate={user?.voiceRate}
                          playbackKey={`dash-recent-${item.id}`}
                          compact
                          variant="outline"
                          onError={setListError}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="lg:col-span-5 rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#173F35]/10">
                <div>
                  <h2
                    className="text-lg font-semibold text-[#102D27]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Saved Phrases
                  </h2>
                  <p className="text-xs text-[#777B78] tabular-nums">
                    {savedCount} bookmarked
                  </p>
                </div>
                <Link
                  to="/saved"
                  className="text-xs font-semibold text-[#173F35] hover:text-[#D88966]"
                >
                  Open saved
                </Link>
              </div>

              {loadingSummary ? (
                <div className="py-10 text-center text-sm text-[#777B78]">
                  Loading saved phrases...
                </div>
              ) : savedPreview.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-[#777B78]">
                    Bookmark essential sentences for quick offline-style access on the move.
                  </p>
                  <Link
                    to="/phrases"
                    className="mt-3 inline-block text-xs font-semibold text-[#173F35] underline"
                  >
                    Browse Travel Phrasebook
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[#173F35]/8">
                  {savedPreview.map((item) => (
                    <li key={item.id} className="py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#777B78]">
                          {item.category} · {item.targetLang}
                        </p>
                        <p className="mt-1 text-sm font-medium text-[#102D27] line-clamp-1">
                          {item.translatedText}
                        </p>
                        <p className="text-xs text-[#777B78] line-clamp-1">{item.originalText}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        <AudioPlayButton
                          text={item.translatedText}
                          language={item.targetLang}
                          rate={user?.voiceRate}
                          playbackKey={`dash-saved-${item.id}`}
                          compact
                          variant="outline"
                          onError={setListError}
                        />
                        <button
                          type="button"
                          disabled={deletingSavedId === item.id}
                          onClick={() => handleDeleteSavedPreview(item.id)}
                          aria-label={`Remove "${item.originalText}" from saved phrases`}
                          title="Remove saved phrase"
                          className="h-8 w-8 rounded-full border border-[#D88966]/35 flex items-center justify-center text-[#B85E3B] hover:bg-[#D88966]/10 disabled:opacity-40 transition-colors"
                        >
                          {deletingSavedId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-6 pt-5 border-t border-[#173F35]/10">
              <p className="text-xs font-semibold text-[#777B78] mb-3">
                Phrasebook Categories
              </p>
              <div className="flex flex-wrap gap-2">
                {PHRASE_CATEGORIES.slice(0, 6).map((cat) => (
                  <Link
                    key={cat}
                    to={`/phrases?category=${encodeURIComponent(cat)}`}
                    className="rounded-xl bg-[#F7F5EF] border border-[#173F35]/10 px-3 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/60 transition-colors"
                  >
                    {cat}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
