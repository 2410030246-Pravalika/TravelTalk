import {
  AlertCircle,
  ArrowUpRight,
  Bookmark,
  Check,
  Loader2,
  Search,
  Trash2,
} from '../components/icons.tsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { stopSpeaking } from '../lib/speech.ts';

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

export function HistoryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
    apiFetch<{ items: HistoryItem[] }>(`/api/history${params}`)
      .then((res) => {
        if (active) setItems(res.items);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopSpeaking();
    };
  }, [search]);

  const handleDeleteOne = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/history/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  const handleClearAll = async () => {
    setError('');
    try {
      await apiFetch('/api/history', { method: 'DELETE' });
      setItems([]);
      setConfirmClearAll(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to clear history.');
    }
  };

  const handleSaveToFavorites = async (item: HistoryItem) => {
    try {
      await apiFetch('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          originalText: item.originalText,
          translatedText: item.translatedText,
          sourceLang: item.sourceLang,
          targetLang: item.targetLang,
          transliteration: item.transliteration,
          category: item.mode === 'scan' ? 'Sign & Menu Scan' : 'From History',
        }),
      });
      setSavedIds((prev) => new Set(prev).add(item.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save to favorites.');
    }
  };

  const handleReuse = (item: HistoryItem) => {
    navigate('/translator', {
      state: {
        initialText: item.originalText,
        initialSourceLang: item.sourceLang === 'Detected' ? 'Auto-detect' : item.sourceLang,
        initialTargetLang: item.targetLang,
      },
    });
  };

  return (
    <AppShell
      title="Translation History"
      subtitle="Every translation across text, voice, and sign scanning is preserved for your account."
      action={
        items.length > 0 ? (
          confirmClearAll ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-full bg-[#B85E3B] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Confirm clear all
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="rounded-full border border-[#173F35]/20 bg-white px-4 py-2 text-xs font-medium text-[#102D27]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#173F35]/20 bg-white px-4 py-2 text-xs font-medium text-[#102D27] hover:bg-[#D88966]/15"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear all history</span>
            </button>
          )
        ) : undefined
      }
    >
      <div className="space-y-6">
        <div className="rounded-3xl bg-white border border-[#173F35]/10 p-4 sm:p-5">
          <label htmlFor="history-search" className="sr-only">
            Search translation history
          </label>
          <div className="relative">
            <Search
              className="h-4 w-4 text-[#777B78] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search past translations or languages..."
              className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/50 pl-10 pr-4 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2.5"
          >
            <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#777B78]">
            <Loader2 className="h-6 w-6 animate-spin text-[#173F35]" aria-hidden="true" />
            <p className="text-sm">Loading translation history...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#173F35]/10 p-12 text-center space-y-4">
            <p className="text-base font-medium text-[#102D27]">
              {search ? 'No history items match your search.' : 'Your translation history is empty.'}
            </p>
            <p className="text-sm text-[#777B78]">
              Translations you perform in Text, Voice, or Scan mode will appear here automatically.
            </p>
            <Link
              to="/translator"
              className="inline-block rounded-full bg-[#102D27] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173F35]"
            >
              Start Translating
            </Link>
          </div>
        ) : (
          <div className="rounded-3xl bg-white border border-[#173F35]/10 divide-y divide-[#173F35]/10">
            {items.map((item) => {
              const isSaved = savedIds.has(item.id);
              const timestamp = new Date(item.createdAt).toLocaleString([], {
                dateStyle: 'medium',
                timeStyle: 'short',
              });

              return (
                <article
                  key={item.id}
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <p className="text-xs text-[#777B78] tabular-nums">
                      {item.sourceLang} → {item.targetLang} · {item.mode} · {timestamp}
                    </p>
                    <p className="text-sm text-[#102D27] break-words">{item.originalText}</p>
                    <p className="text-base font-medium text-[#173F35] break-words">
                      {item.translatedText}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <AudioPlayButton
                      text={item.translatedText}
                      language={item.targetLang}
                      rate={user?.voiceRate || 1.0}
                      playbackKey={`history-${item.id}`}
                      idleLabel="Listen"
                      variant="subtle"
                      onError={setError}
                      className="px-3 py-1.5"
                    />

                    <button
                      type="button"
                      onClick={() => handleReuse(item)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F7F5EF] px-3 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/60"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reuse</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveToFavorites(item)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#173F35]/15 px-3 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50"
                    >
                      {isSaved ? (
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

                    <button
                      type="button"
                      onClick={() => handleDeleteOne(item.id)}
                      aria-label="Delete history entry"
                      className="inline-flex items-center gap-1 rounded-full border border-[#D88966]/35 px-3 py-1.5 text-xs font-medium text-[#B85E3B] hover:bg-[#D88966]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
