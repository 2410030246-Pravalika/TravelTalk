import { AlertCircle, CheckCircle2, Loader2, LogOut, Trash2, X } from '../components/icons.tsx';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell.tsx';
import { LanguageSelect } from '../components/LanguageSelect.tsx';
import { useAuth, type UserProfile } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { SUPPORTED_LANGUAGES } from '../shared/languages.ts';

export function ProfilePage() {
  const { user, setUser, logout, clearLocalAuth } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [preferredSourceLang, setPreferredSourceLang] = useState(
    user?.preferredSourceLang || 'English'
  );
  const [preferredTargetLang, setPreferredTargetLang] = useState(
    user?.preferredTargetLang || 'English'
  );
  const [voiceRate, setVoiceRate] = useState(user?.voiceRate ?? 1.0);
  const [voiceAutoPlay, setVoiceAutoPlay] = useState(user?.voiceAutoPlay ?? true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr('');
    setProfileMsg('');

    if (fullName.trim().length < 2) {
      setProfileErr('Full name must be at least 2 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          preferredLanguage:
            SUPPORTED_LANGUAGES.find((language) => language.name === preferredTargetLang)?.code || 'en',
          preferredSourceLang,
          preferredTargetLang,
          voiceRate,
          voiceAutoPlay,
        }),
      });
      setUser(res.user);
      setProfileMsg('Your preferences have been saved.');
    } catch (err: unknown) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr('');
    setPwMsg('');

    if (!currentPassword) {
      setPwErr('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPwErr('New password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }

    setSavingPw(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setPwMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setPwErr(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSavingPw(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const closeDeleteDialog = () => {
    if (deletingAccount) return;
    setDeleteDialogOpen(false);
    setDeletePassword('');
    setDeleteError('');
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    setDeletingAccount(true);
    try {
      await apiFetch<{ message: string }>('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      clearLocalAuth();
      navigate('/', { replace: true });
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete your account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <AppShell
      title="Profile & Settings"
      subtitle="Manage your default travel languages, voice playback preferences, and account security."
      action={
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 rounded-full border border-[#173F35]/20 bg-white px-4 py-2 text-xs font-semibold text-[#102D27] hover:bg-[#DCE8DF]/40"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      }
    >
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Profile & Language Preferences */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-8 space-y-5"
        >
          <div className="pb-4 border-b border-[#173F35]/10">
            <h2
              className="text-xl font-semibold text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Traveler Profile & Languages
            </h2>
            <p className="mt-1 text-xs text-[#777B78] tabular-nums">
              Member since{' '}
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'recently'}
            </p>
          </div>

          {profileErr && (
            <div
              role="alert"
              className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0" aria-hidden="true" />
              <span>{profileErr}</span>
            </div>
          )}

          {profileMsg && (
            <div
              role="status"
              className="rounded-2xl bg-[#DCE8DF]/65 border border-[#173F35]/20 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 text-[#173F35] shrink-0" aria-hidden="true" />
              <span>{profileMsg}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Full name
              </label>
              <input
                id="profile-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-3.5 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-email" className="block text-xs font-medium text-[#777B78] mb-1.5">
                Email address
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full min-h-[42px] rounded-xl border border-[#173F35]/10 bg-[#F7F5EF] px-3.5 py-2 text-sm text-[#777B78]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <LanguageSelect
              id="pref-source"
              label="Preferred source language"
              value={preferredSourceLang}
              onChange={setPreferredSourceLang}
            />
            <LanguageSelect
              id="pref-target"
              label="Preferred target language"
              value={preferredTargetLang}
              onChange={setPreferredTargetLang}
            />
          </div>

          <div className="pt-2 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="voice-rate" className="font-medium text-[#777B78]">
                  Voice playback speed
                </label>
                <span className="font-semibold text-[#173F35] tabular-nums">
                  {voiceRate.toFixed(1)}x
                </span>
              </div>
              <input
                id="voice-rate"
                type="range"
                min="0.6"
                max="1.5"
                step="0.1"
                value={voiceRate}
                onChange={(e) => setVoiceRate(Number(e.target.value))}
                className="w-full accent-[#173F35]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#102D27] cursor-pointer">
              <input
                type="checkbox"
                checked={voiceAutoPlay}
                onChange={(e) => setVoiceAutoPlay(e.target.checked)}
                className="h-4 w-4 rounded border-[#173F35]/30 text-[#173F35] focus:ring-[#173F35]"
              />
              <span>Automatically play translated speech in Voice Conversation mode</span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-full bg-[#102D27] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173F35] disabled:opacity-60 inline-flex items-center gap-2"
            >
              {savingProfile ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Preferences</span>
              )}
            </button>
          </div>
        </form>

        {/* Password Security */}
        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-5 rounded-3xl bg-white border border-[#173F35]/10 p-6 sm:p-8 space-y-4"
        >
          <div className="pb-4 border-b border-[#173F35]/10">
            <h2
              className="text-xl font-semibold text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Account Security
            </h2>
            <p className="mt-1 text-xs text-[#777B78]">Update your account password.</p>
          </div>

          {pwErr && (
            <div
              role="alert"
              className="rounded-2xl bg-[#D88966]/15 border border-[#D88966]/40 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2"
            >
              <AlertCircle className="h-4 w-4 text-[#B85E3B] shrink-0" aria-hidden="true" />
              <span>{pwErr}</span>
            </div>
          )}

          {pwMsg && (
            <div
              role="status"
              className="rounded-2xl bg-[#DCE8DF]/65 border border-[#173F35]/20 px-4 py-3 text-sm text-[#102D27] flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 text-[#173F35] shrink-0" aria-hidden="true" />
              <span>{pwMsg}</span>
            </div>
          )}

          <div>
            <label htmlFor="curr-pw" className="block text-xs font-medium text-[#777B78] mb-1.5">
              Current password
            </label>
            <input
              id="curr-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-3.5 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="next-pw" className="block text-xs font-medium text-[#777B78] mb-1.5">
              New password
            </label>
            <input
              id="next-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="8+ characters with letters & numbers"
              className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-3.5 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="conf-next-pw" className="block text-xs font-medium text-[#777B78] mb-1.5">
              Confirm new password
            </label>
            <input
              id="conf-next-pw"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-3.5 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingPw}
            className="w-full rounded-full border border-[#173F35] bg-white px-5 py-2.5 text-sm font-semibold text-[#173F35] hover:bg-[#173F35] hover:text-white transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {savingPw ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Updating...</span>
              </>
            ) : (
              <span>Update Password</span>
            )}
          </button>
        </form>
      </div>

      <section className="mt-6 rounded-3xl border border-red-200/80 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className="text-xl font-semibold text-[#102D27]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Delete Account
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#777B78]">
              Permanently remove your account, saved translations, and translation history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteDialogOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-red-300 bg-white px-5 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete Account
          </button>
        </div>
      </section>

      {deleteDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102D27]/55 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            onSubmit={handleDeleteAccount}
            className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="delete-account-title"
                  className="text-2xl font-semibold text-[#102D27]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Permanently delete your account?
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDeleteDialog}
                disabled={deletingAccount}
                aria-label="Close dialog"
                className="rounded-full p-2 text-[#777B78] hover:bg-[#F7F5EF] disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-6 text-[#777B78]">
              This action is permanent and cannot be undone. Your account, saved translations,
              preferences, and translation history will be deleted.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="mt-5">
              <label
                htmlFor="delete-account-password"
                className="mb-1.5 block text-xs font-medium text-[#777B78]"
              >
                Enter your current password to continue
              </label>
              <input
                id="delete-account-password"
                type="password"
                autoComplete="current-password"
                required
                value={deletePassword}
                onChange={(e) => {
                  setDeletePassword(e.target.value);
                  setDeleteError('');
                }}
                className="w-full min-h-[42px] rounded-xl border border-[#173F35]/15 bg-[#F7F5EF]/45 px-3.5 py-2 text-sm text-[#102D27] focus:border-[#173F35] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDeleteDialog}
                disabled={deletingAccount}
                className="rounded-full border border-[#173F35]/20 px-5 py-2.5 text-sm font-semibold text-[#102D27] hover:bg-[#F7F5EF] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!deletePassword || deletingAccount}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-red-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingAccount ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Permanently Delete</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
