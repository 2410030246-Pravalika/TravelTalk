import { AlertCircle, Check, Globe2, Loader2 } from '../components/icons.tsx';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { SUPPORTED_LANGUAGES } from '../shared/languages.ts';

export function LanguageSelectionPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleContinue = async () => {
    setSaving(true);
    setError('');
    try {
      const response = await apiFetch<{ user: NonNullable<typeof user> }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          preferredLanguage: selectedLanguage,
          preferredSourceLang: 'English',
        }),
      });
      setUser(response.user);
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save your language. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F7F5EF] px-4 py-8 text-[#102D27] sm:px-6 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-3xl flex-col">
        <div className="mb-10 flex justify-center sm:mb-14">
          <BrandLogo />
        </div>

        <section className="my-auto rounded-3xl border border-[#173F35]/10 bg-white p-6 shadow-[0_12px_40px_rgba(16,45,39,0.06)] sm:p-10">
          <div className="mx-auto max-w-xl text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DCE8DF] text-[#173F35]">
              <Globe2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1
              className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Choose your preferred language
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#777B78]">
              We’ll use this as your default translation language. You can change it anytime in Profile &amp; Settings.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mx-auto mt-6 flex max-w-xl items-start gap-2.5 rounded-2xl border border-[#D88966]/40 bg-[#D88966]/15 px-4 py-3 text-sm"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B85E3B]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <fieldset className="mx-auto mt-8 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            <legend className="sr-only">Select one preferred language</legend>
            {SUPPORTED_LANGUAGES.map((language) => {
              const selected = selectedLanguage === language.code;
              return (
                <label
                  key={language.code}
                  className={`flex min-h-[76px] cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 transition-colors sm:px-5 ${
                    selected
                      ? 'border-[#173F35] bg-[#DCE8DF]/55 ring-1 ring-[#173F35]/20'
                      : 'border-[#173F35]/15 bg-white hover:bg-[#F7F5EF]/70'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="preferred-language"
                      value={language.code}
                      checked={selected}
                      onChange={() => setSelectedLanguage(language.code)}
                      className="h-4 w-4 accent-[#173F35]"
                    />
                    <span>
                      <span className="block text-sm font-semibold">{language.name}</span>
                      <span className="mt-0.5 block text-base text-[#777B78]" lang={language.bcp47}>
                        {language.nativeName}
                      </span>
                    </span>
                  </span>
                  {selected && <Check className="h-5 w-5 text-[#173F35]" aria-hidden="true" />}
                </label>
              );
            })}
          </fieldset>

          <div className="mx-auto mt-8 max-w-xl">
            <button
              type="button"
              onClick={() => void handleContinue()}
              disabled={saving || !user}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#102D27] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173F35] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Continue</span>
              )}
            </button>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-[#777B78]">
          Every language. Every journey.
        </p>
      </div>
    </main>
  );
}
