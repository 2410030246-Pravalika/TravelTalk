import { AlertCircle, CheckCircle2, Loader2 } from '../components/icons.tsx';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { apiFetch } from '../lib/api.ts';

function consumeInitialResetToken() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') || '';
  if (token) {
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname
    );
  }
  return token;
}

const initialResetToken = consumeInitialResetToken();

export function ForgotPasswordPage() {
  const [mode, setMode] = useState<'request' | 'reset'>(initialResetToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialResetToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [developerResetUrl, setDeveloperResetUrl] = useState('');

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConfirmation('');
    setDeveloperResetUrl('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; resetUrl?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setConfirmation(res.message);
      setDeveloperResetUrl(res.resetUrl || '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConfirmation('');

    if (!token.trim()) {
      setError('Please enter your reset token.');
      return;
    }
    if (Array.from(newPassword).length < 8 || !/\p{L}/u.test(newPassword) || !/\p{N}/u.test(newPassword)) {
      setError('New password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), newPassword, confirmPassword }),
      });
      setConfirmation(res.message);
      setToken('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#102D27] flex flex-col justify-between px-4 py-8">
      <div className="mx-auto w-full max-w-md flex items-center justify-between">
        <Link to="/" aria-label="Return to TravelTalk Home">
          <BrandLogo />
        </Link>
        <Link to="/login" className="text-sm font-medium text-[#173F35] hover:underline">
          Back to login
        </Link>
      </div>

      <main className="mx-auto w-full max-w-md my-10">
        <div className="rounded-3xl bg-white border border-[#173F35]/10 shadow-[0_12px_40px_rgba(16,45,39,0.06)] p-8 sm:p-10">
          <h1
            className="text-3xl font-semibold tracking-tight text-[#102D27]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {mode === 'request' ? 'Reset your password' : 'Choose a new password'}
          </h1>
          <p className="mt-2 text-sm text-[#777B78]">
            {mode === 'request'
              ? 'Enter your registered email address to request a password reset.'
              : 'Open your secure reset link or enter its token, then choose a new password. Use at least 8 characters, including letters and numbers.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {confirmation && (
            <div
              role="status"
              className="mt-5 rounded-2xl bg-[#DCE8DF]/65 border border-[#173F35]/20 px-4 py-3 text-sm text-[#102D27] flex items-start gap-2.5"
            >
              <CheckCircle2 className="h-4 w-4 text-[#173F35] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {confirmation}
                {developerResetUrl && (
                  <>
                    {' '}
                    <a
                      href={developerResetUrl}
                      className="font-semibold underline"
                    >
                      Open local developer reset link
                    </a>
                  </>
                )}
              </span>
            </div>
          )}

          {mode === 'request' ? (
            <form onSubmit={handleRequestReset} className="mt-6 space-y-5" noValidate>
              <div>
                <label htmlFor="reset-email" className="block text-xs font-medium text-[#777B78] mb-1.5">
                  Registered email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-[#102D27] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173F35] disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Sending request...</span>
                  </>
                ) : (
                  <span>Send Reset Instructions</span>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCompleteReset} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="reset-token" className="block text-xs font-medium text-[#777B78] mb-1.5">
                  Reset token
                </label>
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="new-pw" className="block text-xs font-medium text-[#777B78] mb-1.5">
                  New password
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ characters with letters & numbers"
                  className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="confirm-pw" className="block text-xs font-medium text-[#777B78] mb-1.5">
                  Confirm new password
                </label>
                <input
                  id="confirm-pw"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-[#102D27] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173F35] disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Updating password...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-[#173F35]/10 flex items-center justify-between text-xs text-[#777B78]">
            <button
              type="button"
              onClick={() => {
                setError('');
                setConfirmation('');
                setDeveloperResetUrl('');
                setMode(mode === 'request' ? 'reset' : 'request');
              }}
              className="font-medium text-[#173F35] hover:underline"
            >
              {mode === 'request' ? 'Already have a reset token?' : 'Request a new reset link'}
            </button>
            <Link to="/login" className="font-medium text-[#102D27] hover:underline">
              Return to sign in
            </Link>
          </div>
        </div>
      </main>

      <p className="text-center text-xs text-[#777B78]">Every language. Every journey.</p>
    </div>
  );
}
