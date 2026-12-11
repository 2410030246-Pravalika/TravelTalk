import { Compass } from './icons.tsx';
import { useState } from 'react';

interface ScenicImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ScenicImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'TravelTalk Destination',
}: ScenicImageProps) {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#173F35] via-[#102D27] to-[#264E43] text-[#DCE8DF] p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="h-8 w-8 mb-2 opacity-80" aria-hidden="true" />
        <span className="text-xs font-medium tracking-wide opacity-80">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}
