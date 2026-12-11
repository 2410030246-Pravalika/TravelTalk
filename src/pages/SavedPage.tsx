import { AlertCircle, Check, Copy, Loader2, Search, Trash2 } from '../components/icons.tsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell.tsx';
import { AudioPlayButton } from '../components/AudioPlayButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { stopSpeaking } from '../lib/speech.ts';

interface SavedItem {
  id: number;
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  transliteration: string;
  category: string;
  createdAt: string;
}

export function SavedPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<SavedItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
    apiFetch<{ items: SavedItem[] }>(`/api/saved${params}`)
      .then((res) => {
        if (active) setItems(res.items);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load saved items.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopSpeaking();
    };
  }, [search]);

  const handleCopy = async (item: SavedItem) => {
    try {
      await navigator.clipboard.writeText(item.translatedText);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError('Could not copy text.');
    }
  };

  const handleDelete = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/saved/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  return (
    <AppShell
      title="Saved Translations"
      subtitle="Your bookmarked sentences and essential travel phrases, synced to your account."
    >
      <div className="space-y-6">
        <div className="rounded-3xl bg-white border border-[#173F35]/10 p-4 sm:p-5">
          <label htmlFor="saved-search" className="sr-only">
            Search saved translations
          </label>
          <div className="relative">
            <Search
              className="h-4 w-4 text-[#777B78] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="saved-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved phrases, translations, or languages..."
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
            <p className="text-sm">Loading saved translations...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#173F35]/10 p-12 text-center space-y-4">
            <p className="text-base font-medium text-[#102D27]">
              {search ? 'No saved translations match your search.' : 'No saved translations yet.'}
            </p>
            <p className="text-sm text-[#777B78] max-w-md mx-auto">
              Save useful translations from the Text Translator, Scan workspace, or Travel
              Phrasebook so you can pull them up anytime.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to="/translator"
                className="rounded-full bg-[#102D27] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#173F35]"
              >
                Open Translator
              </Link>
              <Link
                to="/phrases"
                className="rounded-full border border-[#173F35]/20 bg-white px-5 py-2.5 text-xs font-semibold text-[#102D27] hover:bg-[#F7F5EF]"
              >
                Browse Phrases
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {items.map((item) => (
              <article
                key={item.id}
                className="rounded-3xl bg-white border border-[#173F35]/10 p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[#777B78] tabular-nums">
                    {item.category} · {item.sourceLang} → {item.targetLang} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString()}
                  </p>
                  <p className="mt-2 text-sm text-[#102D27]/80">{item.originalText}</p>
                  <p className="mt-2 text-xl font-medium text-[#173F35] leading-snug">
                    {item.translatedText}
                  </p>
                  {item.transliteration && (
                    <p className="mt-1.5 text-xs text-[#777B78]">{item.transliteration}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#173F35]/8 flex items-center gap-2">
                  <AudioPlayButton
                    text={item.translatedText}
                    language={item.targetLang}
                    rate={user?.voiceRate || 1.0}
                    playbackKey={`saved-${item.id}`}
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
                    {copiedId === item.id ? (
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
                    onClick={() => handleDelete(item.id)}
                    aria-label="Delete saved translation"
                    className="ml-auto inline-flex items-center gap-1 rounded-full border border-[#D88966]/35 px-3 py-1.5 text-xs font-medium text-[#B85E3B] hover:bg-[#D88966]/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
