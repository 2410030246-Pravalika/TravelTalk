import { Menu, X } from './icons.tsx';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { BrandLogo } from './BrandLogo.tsx';

export function PublicNavbar() {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'Home', to: '/' },
    { label: 'About', to: '/about' },
    { label: 'Explore Phrases', to: '/phrases' },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="fixed top-4 inset-x-0 z-50 px-4">
      <div className="mx-auto max-w-5xl rounded-full bg-white/92 backdrop-blur-md border border-[#173F35]/10 shadow-[0_8px_30px_rgba(16,45,39,0.08)] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-6">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="shrink-0"
          aria-label="TravelTalk Home"
        >
          <BrandLogo />
        </Link>

        <nav
          aria-label="Main Navigation"
          className="hidden md:flex items-center gap-6"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive(item.to)
                  ? 'text-[#102D27] underline underline-offset-4 decoration-[#D88966] decoration-2'
                  : 'text-[#102D27]/75 hover:text-[#102D27] hover:underline underline-offset-4'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <Link
              to="/dashboard"
              className="rounded-full bg-[#102D27] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#173F35] whitespace-nowrap shrink-0"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-1.5 text-sm font-medium text-[#102D27] hover:text-[#173F35] transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="rounded-full bg-[#102D27] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#173F35] whitespace-nowrap shrink-0"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full text-[#102D27] hover:bg-[#DCE8DF]/50 transition-colors"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden mx-auto max-w-5xl mt-2 rounded-3xl bg-white/96 backdrop-blur-md border border-[#173F35]/10 shadow-lg p-5">
          <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  isActive(item.to)
                    ? 'bg-[#DCE8DF]/60 text-[#102D27]'
                    : 'text-[#102D27]/80 hover:bg-[#F7F5EF]'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 pt-4 border-t border-[#173F35]/10 flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="w-full text-center rounded-full bg-[#102D27] px-5 py-2.5 text-sm font-medium text-white"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-full border border-[#173F35]/20 px-4 py-2.5 text-sm font-medium text-[#102D27]"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-full bg-[#102D27] px-4 py-2.5 text-sm font-medium text-white"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
