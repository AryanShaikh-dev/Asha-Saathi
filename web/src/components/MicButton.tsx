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
        relative min-h-[56px] min-w-[180px] rounded-xl px-8 py-3.5
        text-base font-medium
        transition-all duration-200
        focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-neutral-950
        disabled:opacity-40 disabled:cursor-not-allowed
        ${isRecording
          ? 'bg-red-600 text-white hover:bg-red-500 focus:ring-red-500 mic-pulse'
          : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 focus:ring-neutral-400 shadow-lg'
        }
      `}
    >
      <span className="relative z-10 flex items-center justify-center gap-2">
        <span aria-hidden="true">{isRecording ? '⏹' : '🎤'}</span>
        {label}
      </span>
    </button>
  );
}
