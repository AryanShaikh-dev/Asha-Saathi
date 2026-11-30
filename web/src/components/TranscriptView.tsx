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
    <section className="surface-card p-5 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p
          className="text-2xl font-semibold leading-snug text-[var(--text-primary)]"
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
          className="min-h-[44px] min-w-[44px] shrink-0 rounded-xl border border-[var(--border-muted)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-green)]/50 transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] disabled:opacity-30"
        >
          🔊 {formatPrompt('ui.replay', lang)}
        </button>
      </div>

      {transcript && (
        <div
          className="mt-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 animate-fade-in"
          aria-live="polite"
          aria-atomic="true"
        >
          <span className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {formatPrompt('ui.transcriptLabel', lang)}
          </span>
          <p className="mt-1.5 text-base text-[var(--text-primary)]">{transcript}</p>
        </div>
      )}
    </section>
  );
}
