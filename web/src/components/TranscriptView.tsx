'use client';

import { formatPrompt, PromptLanguage } from '@/lib/prompts';

export interface TranscriptViewProps {
  promptText: string;
  transcript: string;
  lang: PromptLanguage;
  canReplay: boolean;
  onReplay: () => void;
}

export function TranscriptView({ promptText, transcript, lang, canReplay, onReplay }: TranscriptViewProps) {
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p
          className="text-lg sm:text-xl font-medium leading-snug text-neutral-100"
          aria-live="polite"
          aria-atomic="true"
        >
          {promptText}
        </p>
        <button
          id="replay-btn"
          type="button"
          onClick={onReplay}
          disabled={!canReplay}
          aria-label={formatPrompt('ui.replay', lang)}
          className="min-h-[40px] min-w-[40px] shrink-0 rounded-xl border border-neutral-700 bg-transparent px-3.5 py-2 text-xs sm:text-sm font-medium text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100 transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 disabled:opacity-30"
        >
          🔊 {formatPrompt('ui.replay', lang)}
        </button>
      </div>

      {transcript && (
        <div
          className="mt-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3 animate-fade-in"
          aria-live="polite"
          aria-atomic="true"
        >
          <span className="block text-xs font-medium uppercase tracking-wide text-neutral-400">
            {formatPrompt('ui.transcriptLabel', lang)}
          </span>
          <p className="mt-1 text-sm text-neutral-100">{transcript}</p>
        </div>
      )}
    </section>
  );
}
