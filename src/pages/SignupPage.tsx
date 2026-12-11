import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from '../components/icons.tsx';
import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';

export function SignupPage() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user && !success) {
    return <Navigate to="/dashboard" replace />;
  }

  const hasLength = password.length >= 8;
  const hasLetterAndNum = /[A-Za-z]/.test(password) && /\d/.test(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!hasLength || !hasLetterAndNum) {
      setError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        acceptedTerms,
      });
      setSuccess('Account created. Choose your preferred language to continue...');
      navigate('/select-language', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create account right now.');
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
          Sign in
        </Link>
      </div>

      <main className="mx-auto w-full max-w-md my-8">
        <div className="rounded-3xl bg-white border border-[#173F35]/10 shadow-[0_12px_40px_rgba(16,45,39,0.06)] p-8 sm:p-10">
          <h1
            className="text-3xl font-semibold tracking-tight text-[#102D27]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Begin your journey
          </h1>
          <p className="mt-2 text-sm text-[#777B78]">
            Create a personal TravelTalk account to translate, speak, scan, and save phrases.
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

          {success && (
            <div
              role="status"
              className="mt-5 rounded-2xl bg-[#DCE8DF]/65 border border-[#173F35]/20 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2.5"
            >
              <CheckCircle2 className="h-4 w-4 text-[#173F35] shrink-0" aria-hidden="true" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="signup-name" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-4 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters with letters & numbers"
                  className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 pl-4 pr-11 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#777B78] hover:text-[#102D27]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span className={hasLength ? 'text-[#173F35] font-medium' : 'text-[#777B78]'}>
                  {hasLength ? '✓' : '·'} 8+ characters
                </span>
                <span className={hasLetterAndNum ? 'text-[#173F35] font-medium' : 'text-[#777B78]'}>
                  {hasLetterAndNum ? '✓' : '·'} Letters & numbers
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="signup-confirm" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Confirm password
              </label>
              <div className="relative">
                <input
                  id="signup-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full min-h-[44px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 pl-4 pr-11 py-2.5 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#777B78] hover:text-[#102D27]"
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#777B78] leading-relaxed cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#173F35]/30 text-[#173F35] focus:ring-[#173F35]"
              />
              <span>
                I agree to the{' '}
                <Link to="/about#privacy" className="text-[#173F35] underline">
                  Terms of Service and Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-full bg-[#102D27] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173F35] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Creating account...</span>
                </>
              ) : (
                <span>Create Account</span>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#777B78]">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#173F35] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>

      <p className="text-center text-xs text-[#777B78]">
        Every language. Every journey.
      </p>
    </div>
  );
}
