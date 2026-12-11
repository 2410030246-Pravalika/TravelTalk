import { Loader2, Volume2 } from './icons.tsx';
import { speakText, stopSpeaking, useSpeechPlayback } from '../lib/speech.ts';

interface AudioPlayButtonProps {
  text?: string | null;
  language?: string;
  rate?: number;
  playbackKey: string;
  idleLabel?: string;
  compact?: boolean;
  variant?: 'outline' | 'subtle' | 'solid-white' | 'soft-light';
  onError?: (message: string) => void;
  className?: string;
  ariaLabel?: string;
}

function AudioEqualizerBars({ light = false }: { light?: boolean }) {
  const barColor = light ? 'bg-white' : 'bg-[#173F35]';
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5 w-3.5 justify-center" aria-hidden="true">
      <span className={`w-[2.5px] h-3 rounded-full ${barColor} audio-bar-1`} />
      <span className={`w-[2.5px] h-3.5 rounded-full ${barColor} audio-bar-2`} />
      <span className={`w-[2.5px] h-2.5 rounded-full ${barColor} audio-bar-3`} />
    </span>
  );
}

export function AudioPlayButton({
  text,
  language,
  rate,
  playbackKey,
  idleLabel = 'Listen',
  compact = false,
  variant = 'outline',
  onError,
  className = '',
  ariaLabel,
}: AudioPlayButtonProps) {
  const playback = useSpeechPlayback();
  const isCurrent = playback.key === playbackKey;
  const isLoading = isCurrent && playback.status === 'loading';
  const isPlaying = isCurrent && playback.status === 'playing';
  const disabled = !text || !text.trim();

  const handleClick = () => {
    if (disabled) return;
    if (isCurrent) {
      stopSpeaking();
      return;
    }
    speakText({
      text,
      language,
      rate,
      playbackKey,
    }).catch((err: unknown) => {
      onError?.(err instanceof Error ? err.message : 'Unable to play pronunciation.');
    });
  };

  const baseVariant = (() => {
    if (isPlaying || isLoading) {
      if (variant === 'solid-white') {
        return 'bg-[#DCE8DF] text-[#102D27] border border-[#DCE8DF]';
      }
      return 'bg-[#DCE8DF]/80 text-[#102D27] border border-[#173F35]/30';
    }
    switch (variant) {
      case 'subtle':
        return 'bg-[#F7F5EF] text-[#102D27] hover:bg-[#DCE8DF]/60 border border-transparent';
      case 'solid-white':
        return 'bg-white text-[#102D27] hover:bg-[#DCE8DF] border border-transparent';
      case 'soft-light':
        return 'border border-[#173F35]/20 bg-[#F7F5EF] text-[#102D27] hover:bg-[#DCE8DF]/60';
      case 'outline':
      default:
        return 'border border-[#173F35]/15 bg-white text-[#102D27] hover:bg-[#DCE8DF]/50';
    }
  })();

  if (compact) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={handleClick}
        aria-pressed={isCurrent}
        aria-label={
          isPlaying
            ? `Stop ${language || ''} audio`
            : isLoading
            ? `Loading ${language || ''} audio`
            : ariaLabel || `Play ${language || ''} pronunciation`
        }
        title={isPlaying ? 'Playing — click to stop' : isLoading ? 'Loading audio...' : 'Play pronunciation'}
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full transition-colors disabled:opacity-40 whitespace-nowrap ${
          isPlaying || isLoading ? 'h-8 px-2.5 text-[11px] font-semibold' : 'h-8 w-8'
        } ${baseVariant} ${className}`}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#173F35]" aria-hidden="true" />
            <span>Loading</span>
          </>
        ) : isPlaying ? (
          <>
            <AudioEqualizerBars />
            <span>Playing</span>
          </>
        ) : (
          <Volume2 className="h-3.5 w-3.5 text-[#173F35]" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      aria-pressed={isCurrent}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${baseVariant} ${className}`}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Loading...</span>
        </>
      ) : isPlaying ? (
        <>
          <AudioEqualizerBars />
          <span>Playing</span>
        </>
      ) : (
        <>
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{idleLabel}</span>
        </>
      )}
    </button>
  );
}
