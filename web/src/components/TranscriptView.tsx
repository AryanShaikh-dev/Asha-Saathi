'use client';

import { formatPrompt, PromptLanguage } from '@/lib/prompts';

export interface TranscriptViewProps {
  promptText: string;
  transcript: string;
  lang: PromptLanguage;
  canReplay: boolean;
  onReplay: () => void;
}

export function TranscriptView({
  promptText,
  transcript,
  lang,
  canReplay,
  onReplay,
}: TranscriptViewProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="text-2xl font-semibold leading-snug text-slate-900" aria-live="polite">
          {promptText}
        </p>
        <button
          type="button"
          onClick={onReplay}
          disabled={!canReplay}
          className="min-h-[56px] min-w-[56px] shrink-0 rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-base font-semibold text-slate-900 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-40"
        >
          {formatPrompt('ui.replay', lang)}
        </button>
      </div>

      {transcript && (
        <div className="mt-4 rounded-xl bg-slate-50 p-3" aria-live="polite">
          <span className="block text-sm font-medium text-slate-600">
            {formatPrompt('ui.transcriptLabel', lang)}
          </span>
          <p className="mt-1 text-lg text-slate-900">{transcript}</p>
        </div>
      )}
    </section>
  );
}
