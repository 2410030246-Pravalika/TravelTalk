import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo.tsx';

export function PublicFooter() {
  return (
    <footer className="bg-[#F7F5EF] border-t border-[#173F35]/12 text-[#102D27]">
      <div className="mx-auto max-w-6xl px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div>
          <Link to="/" aria-label="TravelTalk Home">
            <BrandLogo />
          </Link>
          <p className="mt-2.5 text-sm text-[#777B78]">
            Every language. Every journey.
          </p>
        </div>

        <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-6 text-sm text-[#102D27]/80">
          <Link to="/about" className="hover:text-[#102D27] transition-colors whitespace-nowrap">
            About
          </Link>
          <a href="/#features" className="hover:text-[#102D27] transition-colors whitespace-nowrap">
            Features
          </a>
          <Link to="/about#privacy" className="hover:text-[#102D27] transition-colors whitespace-nowrap">
            Privacy
          </Link>
          <Link to="/about#contact" className="hover:text-[#102D27] transition-colors whitespace-nowrap">
            Contact
          </Link>
        </nav>

        <p className="text-xs text-[#777B78] tabular-nums">
          © {new Date().getFullYear()} TravelTalk. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
