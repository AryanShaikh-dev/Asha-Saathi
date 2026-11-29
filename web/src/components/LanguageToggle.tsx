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
    <div role="group" aria-label="Language" className="flex flex-wrap gap-2">
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`min-h-[56px] min-w-[56px] rounded-xl border px-4 py-2 text-base font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              active
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
