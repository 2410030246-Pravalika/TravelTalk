import { AlertCircle, Eye, EyeOff, Loader2 } from '../components/icons.tsx';
import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const authenticatedUser = await login({ email: trimmedEmail, password, rememberMe });
      navigate(
        authenticatedUser.preferredLanguage ? redirectTarget : '/select-language',
        { replace: true }
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.');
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
        <Link to="/signup" className="text-sm font-medium text-[#173F35] hover:underline">
          Create account
        </Link>
      </div>

      <main className="mx-auto w-full max-w-md my-10">
        <div className="rounded-3xl bg-white border border-[#173F35]/10 shadow-[0_12px_40px_rgba(16,45,39,0.06)] p-8 sm:p-10">
          <h1
            className="text-3xl font-semibold tracking-tight text-[#102D27]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-[#777B78]">
            Sign in to access your saved phrases, history, and travel translator.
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

          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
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
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-[#777B78]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#173F35] hover:text-[#D88966] transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#102D27]/85 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#173F35]/30 text-[#173F35] focus:ring-[#173F35]"
              />
              <span>Remember me on this device</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-full bg-[#102D27] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#173F35] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#777B78]">
            New to TravelTalk?{' '}
            <Link to="/signup" className="font-semibold text-[#173F35] hover:underline">
              Create an account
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
