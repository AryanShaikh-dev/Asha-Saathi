'use client';

import { formatPrompt, PromptLanguage } from '@/lib/prompts';

export interface MicButtonProps {
  isRecording: boolean;
  disabled?: boolean;
  lang: PromptLanguage;
  onClick: () => void;
}

export function MicButton({ isRecording, disabled = false, lang, onClick }: MicButtonProps) {
  const label = isRecording ? formatPrompt('ui.micStop', lang) : formatPrompt('ui.micStart', lang);

  return (
    <button
      id="mic-btn"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={isRecording}
      className={`
        relative min-h-[80px] min-w-[80px] rounded-full px-10 py-5
        text-lg font-bold text-white
        transition-all duration-200
        focus:outline-none focus:ring-4 focus:ring-offset-2 focus:ring-offset-[var(--bg-base)]
        disabled:opacity-40 disabled:cursor-not-allowed
        ${isRecording
          ? 'bg-[var(--accent-red)] hover:bg-[var(--accent-red-h)] focus:ring-[var(--accent-red)]/50 mic-pulse'
          : 'bg-[var(--accent-green)] hover:bg-[var(--accent-green-h)] focus:ring-[var(--accent-green)]/50 shadow-[0_0_20px_rgba(46,160,67,0.3)]'
        }
      `}
    >
      <span className="relative z-10 flex items-center gap-2">
        <span aria-hidden="true">{isRecording ? '⏹' : '🎤'}</span>
        {label}
      </span>
    </button>
  );
}
