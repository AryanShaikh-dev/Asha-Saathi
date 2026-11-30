'use client';

import { LanguagePreference } from '@/lib/language';

export interface LanguageToggleProps {
  value: LanguagePreference;
  onChange: (lang: LanguagePreference) => void;
}

const OPTIONS: readonly { value: LanguagePreference; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'mr', label: 'मराठी' },
  { value: 'hi', label: 'हिंदी' },
  { value: 'en', label: 'English' },
];

export function LanguageToggle({ value, onChange }: LanguageToggleProps) {
  return (
    <div role="group" aria-label="Language" className="flex flex-wrap gap-1.5">
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            id={`lang-${opt.value}`}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`min-h-[44px] min-w-[44px] rounded-xl border px-3 py-1.5 text-sm font-bold transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] ${
              active
                ? 'border-[var(--accent-green)]/50 bg-[var(--accent-green)]/20 text-[var(--accent-green-h)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-muted)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
