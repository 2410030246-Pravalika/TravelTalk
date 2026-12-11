interface BrandLogoProps {
  variant?: 'dark' | 'light';
  className?: string;
}

export function BrandLogo({ variant = 'dark', className = '' }: BrandLogoProps) {
  const textColor = variant === 'light' ? 'text-white' : 'text-[#102D27]';
  const iconBg = variant === 'light' ? 'bg-white/15 text-white' : 'bg-[#173F35] text-[#F7F5EF]';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <span
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${iconBg}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9">
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8" />
          <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
        </svg>
      </span>
      <span
        className={`text-lg font-semibold tracking-tight ${textColor}`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        TravelTalk
      </span>
    </span>
  );
}
