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
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={isRecording}
      className={`min-h-[72px] min-w-[72px] rounded-full px-8 py-4 text-xl font-bold text-white shadow-lg transition focus:outline-none focus:ring-4 focus:ring-offset-2 disabled:opacity-50 ${
        isRecording
          ? 'bg-red-600 hover:bg-red-700 focus:ring-red-400'
          : 'bg-emerald-700 hover:bg-emerald-800 focus:ring-emerald-400'
      }`}
    >
      {label}
    </button>
  );
}
