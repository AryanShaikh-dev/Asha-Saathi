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
    <div role="group" aria-label="Language" className="flex flex-wrap gap-1 rounded-xl bg-neutral-800 p-1">
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            id={`lang-${opt.value}`}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`min-h-[36px] min-w-[44px] rounded-lg px-3 py-1 text-xs sm:text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 ${
              active
                ? 'bg-neutral-700 text-neutral-100 shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
