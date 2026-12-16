import { AlertCircle, Bookmark, Check, Copy, Loader2, Search } from '../components/icons.tsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { stopSpeaking } from '../lib/speech.ts';
import { PHRASE_CATEGORIES } from '../shared/languages.ts';

interface PhraseItem {
  id: number;
  category: string;
  sourceLang: string;
  targetLang: string;
  originalPhrase: string;
  translation: string;
  pronunciation: string;
}

export function PhrasesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCategory = searchParams.get('category') || 'All';
  const [category, setCategory] = useState(
    initialCategory === 'All' ||
      PHRASE_CATEGORIES.includes(initialCategory as (typeof PHRASE_CATEGORIES)[number])
      ? initialCategory
      : 'All'
  );
  const [targetLang, setTargetLang] = useState(user?.preferredTargetLang || 'English');
  const [search, setSearch] = useState('');

  const [phrases, setPhrases] = useState<PhraseItem[]>([]);
  const visiblePhrases = phrases.filter((item) => item.targetLang === targetLang);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [savedIds, setSavedIds] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    if (user?.preferredTargetLang) {
      setTargetLang(user.preferredTargetLang);
    }
  }, [user?.preferredTargetLang]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setSavedIds(new Map());
      return () => {
        active = false;
      };
    }

    apiFetch<{
      items: Array<{ id: number; originalText: string; targetLang: string }>;
    }>('/api/saved')
      .then(({ items }) => {
        if (active) {
          setSavedIds(
            new Map(items.map((item) => [`${item.originalText}::${item.targetLang}`, item.id]))
          );
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load saved phrases.');
      });

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setPhrases([]);

    const params = new URLSearchParams({
      category,
      targetLang,
    });
    if (search.trim()) {
      params.set('q', search.trim());
    }

    apiFetch<{ phrases: PhraseItem[]; warning?: string }>(`/api/phrases?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setPhrases(res.phrases);
        setError(res.warning || '');
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load travel phrases.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopSpeaking();
    };
  }, [category, targetLang, search]);

  const handleCategoryChange = (cat: string) => {
    setCategory(cat);
    if (cat === 'All') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', cat);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const handleCopy = async (item: PhraseItem) => {
    try {
      await navigator.clipboard.writeText(item.translation);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError('Could not copy phrase.');
    }
  };

  const handleSave = async (item: PhraseItem) => {
    const key = `${item.originalPhrase}::${item.targetLang}`;
    if (!user) {
      navigate('/login', { state: { from: '/phrases' } });
      return;
    }

    try {
      const existingId = savedIds.get(key);
      if (existingId) {
        await apiFetch(`/api/saved/${existingId}`, { method: 'DELETE' });
        setSavedIds((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
        return;
      }

      const saved = await apiFetch<{ id: number }>('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          originalText: item.originalPhrase,
          translatedText: item.translation,
          sourceLang: item.sourceLang,
          targetLang: item.targetLang,
          transliteration: item.pronunciation,
          category: item.category,
        }),
      });
      setSavedIds((prev) => new Map(prev).set(key, saved.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save phrase.');
    }
  };

  return (
    <AppShell
      title="Explore Travel Phrases"
      subtitle="Practical sentences organized for everyday travel situations, complete with audio and pronunciation."
      action={
        !user ? (
          <Link
            to="/login"
            state={{ from: '/phrases' }}
            className="inline-flex items-center rounded-full bg-[#102D27] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#173F35]"
          >
            Sign in to save phrases
          </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* Controls Bar */}
        <div className="rounded-3xl bg-white border border-[#173F35]/10 p-5 flex flex-col md:flex-row gap-4 items-stretch md:items-end">
          <div className="flex-1">
            <label htmlFor="phrase-search" className="block text-xs font-medium text-[#777B78] mb-1.5">
              Search phrases
            </label>
            <div className="relative">
              <Search
                className="h-4 w-4 text-[#777B78] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="phrase-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search menu, taxi, hospital, Wi-Fi..."
                className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/50 pl-10 pr-4 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <LanguageSelect
            id="phrase-lang"
            label="Translate phrases into"
            value={targetLang}
            onChange={setTargetLang}
            className="md:w-64"
          />
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Phrase categories"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'All'}
            onClick={() => handleCategoryChange('All')}
            className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              category === 'All'
                ? 'bg-[#102D27] text-white'
                : 'bg-white border border-[#173F35]/12 text-[#102D27]/80 hover:bg-[#DCE8DF]/50'
            }`}
          >
            All Categories
          </button>
          {PHRASE_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleCategoryChange(cat)}
                className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#102D27] text-white'
                    : 'bg-white border border-[#173F35]/12 text-[#102D27]/80 hover:bg-[#DCE8DF]/50'
                }`}
              >
                {cat}
              </button>
            );
          })}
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

        {/* Phrase Cards */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#777B78]">
            <Loader2 className="h-6 w-6 animate-spin text-[#173F35]" aria-hidden="true" />
            <p className="text-sm">Loading {targetLang} travel phrases...</p>
          </div>
        ) : visiblePhrases.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#173F35]/10 p-12 text-center">
            <p className="text-sm text-[#777B78]">
              {error
                ? `No cached ${targetLang} phrases are available yet. Please try again later.`
                : 'No matching phrases found.'}
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {visiblePhrases.map((item) => {
              const isSaved = savedIds.has(`${item.originalPhrase}::${item.targetLang}`);
              const isCopied = copiedId === item.id;

              return (
                <article
                  key={`${item.id}-${item.originalPhrase}`}
                  className="rounded-3xl bg-white border border-[#173F35]/10 p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-[#777B78]">
                      {item.category} · English → {item.targetLang}
                    </p>
                    <p className="mt-2 text-sm text-[#102D27]/80">{item.originalPhrase}</p>
                    <p className="mt-2 text-xl font-medium text-[#173F35] leading-snug">
                      {item.translation}
                    </p>
                    {item.pronunciation && (
                      <p className="mt-1.5 text-xs text-[#777B78]">{item.pronunciation}</p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#173F35]/8 flex items-center gap-2">
                    <AudioPlayButton
                      text={item.translation}
                      language={item.targetLang}
                      rate={user?.voiceRate || 1.0}
                      playbackKey={`phrase-${item.id}-${item.originalPhrase}`}
                      idleLabel="Play"
                      variant="subtle"
                      onError={setError}
                      className="px-3.5 py-1.5"
                    />

                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F5EF] px-3.5 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/60"
                    >
                      {isCopied ? (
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
                      onClick={() => handleSave(item)}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#173F35]/15 px-3.5 py-1.5 text-xs font-medium text-[#102D27] hover:bg-[#DCE8DF]/50"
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
