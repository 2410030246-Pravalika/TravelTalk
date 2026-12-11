import {
  Bookmark,
  BookOpen,
  Camera,
  Clock,
  Home,
  Languages,
  LogOut,
  Menu,
  Mic,
  User,
  X,
} from './icons.tsx';
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { BrandLogo } from './BrandLogo.tsx';

interface AppShellProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_LINKS = [
  { label: 'Dashboard', to: '/dashboard', icon: Home },
  { label: 'Text Translator', to: '/translator', icon: Languages },
  { label: 'Voice Conversation', to: '/voice', icon: Mic },
  { label: 'Explore Phrases', to: '/phrases', icon: BookOpen },
  { label: 'Scan & Translate', to: '/scan', icon: Camera },
  { label: 'Saved Translations', to: '/saved', icon: Bookmark },
  { label: 'History', to: '/history', icon: Clock },
  { label: 'Profile & Settings', to: '/profile', icon: User },
];

export function AppShell({ title, subtitle, action, children }: AppShellProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const visibleNavLinks = user ? NAV_LINKS : NAV_LINKS.filter((item) => item.to === '/phrases');

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#102D27] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#102D27] text-[#F7F5EF] border-r border-white/10">
        <div className="px-6 py-6 flex items-center justify-between">
          <Link to={user ? '/dashboard' : '/'} aria-label="TravelTalk Dashboard">
            <BrandLogo variant="light" />
          </Link>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto" aria-label="Workspace Navigation">
          {visibleNavLinks.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#173F35] text-white'
                    : 'text-[#DCE8DF]/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          {user ? (
            <>
              <div className="px-2 pb-3">
                <p className="text-sm font-medium text-white truncate">{user.fullName}</p>
                <p className="text-xs text-[#DCE8DF]/65 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#DCE8DF] hover:bg-white/10 hover:text-white transition-colors"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="block rounded-xl px-3 py-2.5 text-sm font-medium text-[#DCE8DF] hover:bg-white/10 hover:text-white transition-colors"
            >
              Sign in to TravelTalk
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-40 h-14 bg-white/95 backdrop-blur-md border-b border-[#173F35]/10 px-4 flex items-center justify-between">
          <Link to={user ? '/dashboard' : '/'} aria-label="TravelTalk Dashboard">
            <BrandLogo />
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#102D27] hover:bg-[#DCE8DF]/40"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-40 bg-[#102D27] text-[#F7F5EF] p-4 overflow-y-auto">
            <nav className="space-y-1" aria-label="Mobile Workspace Navigation">
              {visibleNavLinks.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                      active ? 'bg-[#173F35] text-white' : 'text-[#DCE8DF]/85 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mt-6 pt-4 border-t border-white/10">
              {user ? (
                <>
                  <p className="px-2 text-sm font-medium text-white">{user.fullName}</p>
                  <p className="px-2 text-xs text-[#DCE8DF]/65 mb-3">{user.email}</p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-[#D88966] hover:bg-white/10"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block rounded-xl px-4 py-3 text-sm font-medium text-[#DCE8DF] hover:bg-white/10"
                >
                  Sign in to TravelTalk
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Top Contextual Bar */}
        <div className="border-b border-[#173F35]/10 bg-white/60">
          <div className="mx-auto max-w-6xl px-4 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0">
              <h1
                className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#102D27] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1 text-sm text-[#777B78]">{subtitle}</p>
              )}
            </div>
            {action && <div className="shrink-0">{action}</div>}
          </div>
        </div>

        {/* Main Content */}
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
