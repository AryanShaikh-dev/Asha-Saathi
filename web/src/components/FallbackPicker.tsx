'use client';

import { useState } from 'react';
import { VisitType } from '@/data/dictionaries';
import { ExtractedDraft } from '@/lib/extract';
import { addDaysUtc, formatIsoDateUtc, normalizeNextVisitDate } from '@/lib/normalize';
import { createEmptyDraft } from '@/lib/planner';
import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';

export interface FallbackPickerProps {
  initialDraft?: ExtractedDraft;
  lang: PromptLanguage;
  onSubmit: (draft: ExtractedDraft) => void;
  onCancel: () => void;
}

const VISIT_TYPES: readonly VisitType[] = [
  'pregnancy_checkup',
  'newborn_visit',
  'vaccination_followup',
];

const VACCINES = ['BCG', 'OPV', 'Pentavalent', 'MR', 'Other'] as const;

const DATE_CHOICES = [
  { label: 'Today', value: 'today' },
  { label: 'Tomorrow', value: 'tomorrow' },
  { label: 'Mon', value: 'Monday' },
  { label: 'Tue', value: 'Tuesday' },
  { label: 'Wed', value: 'Wednesday' },
  { label: 'Thu', value: 'Thursday' },
  { label: 'Fri', value: 'Friday' },
  { label: 'Sat', value: 'Saturday' },
] as const;

function PillButton({
  active,
  children,
  ...rest
}: { active: boolean; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={active}
      className={`min-h-[48px] min-w-[56px] rounded-xl border px-4 py-2 text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] ${
        active
          ? 'border-[var(--accent-green)]/50 bg-[var(--accent-green)]/20 text-[var(--accent-green-h)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-muted)]'
      }`}
    >
      {children}
    </button>
  );
}

export function FallbackPicker({ initialDraft, lang, onSubmit, onCancel }: FallbackPickerProps) {
  const base = initialDraft ?? createEmptyDraft();
  const [name, setName] = useState(base.beneficiaryName ?? '');
  const [visitType, setVisitType] = useState<VisitType>(base.visitType ?? 'vaccination_followup');
  const [vaccineDue, setVaccineDue] = useState<string>(base.vaccineDue ?? 'Pentavalent');
  const [nextVisitDate, setNextVisitDate] = useState<string>(
    base.nextVisitDate ?? formatIsoDateUtc(addDaysUtc(new Date(), 1))
  );

  const handleSubmit = () => {
    if (!name.trim()) return;
    onSubmit({
      ...base,
      beneficiaryName: name.trim(),
      visitType,
      vaccineDue: visitType === 'vaccination_followup' ? vaccineDue : null,
      nextVisitDate,
    });
  };

  return (
    <section
      aria-label="Fallback Picker"
      className="glass-card flex flex-col gap-5 p-5 animate-slide-up"
    >
      {/* Name input */}
      <div>
        <label htmlFor="fallback-name" className="block text-sm font-bold text-[var(--text-primary)]">
          {formatPrompt('ui.fieldName', lang)}
        </label>
        <input
          id="fallback-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[var(--border-muted)] bg-[var(--bg-elevated)] px-4 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-green)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)]"
          placeholder="e.g. Sunita"
        />
      </div>

      {/* Visit type */}
      <div>
        <p className="text-sm font-bold text-[var(--text-primary)]">
          {formatPrompt('ui.fieldVisitType', lang)}
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {VISIT_TYPES.map((vt) => (
            <PillButton key={vt} active={visitType === vt} onClick={() => setVisitType(vt)}>
              {formatPrompt(`visitType_${vt}` as PromptKey, lang)}
            </PillButton>
          ))}
        </div>
      </div>

      {/* Vaccine picker */}
      {visitType === 'vaccination_followup' && (
        <div>
          <p className="text-sm font-bold text-[var(--text-primary)]">
            {formatPrompt('ui.fieldVaccine', lang)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {VACCINES.map((vac) => (
              <PillButton key={vac} active={vaccineDue === vac} onClick={() => setVaccineDue(vac)}>
                {vac}
              </PillButton>
            ))}
          </div>
        </div>
      )}

      {/* Next visit date */}
      <div>
        <p className="text-sm font-bold text-[var(--text-primary)]">
          {formatPrompt('ui.fieldNextVisit', lang)}{' '}
          <span className="text-[var(--accent-green-h)] font-mono text-xs">({nextVisitDate})</span>
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DATE_CHOICES.map((dc) => {
            const resolved = normalizeNextVisitDate(dc.value, new Date()) ?? nextVisitDate;
            const selected = nextVisitDate === resolved;
            return (
              <PillButton key={dc.value} active={selected} onClick={() => setNextVisitDate(resolved)}>
                {dc.label}
              </PillButton>
            );
          })}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3 pt-1">
        <button
          id="fallback-submit"
          type="button"
          onClick={handleSubmit}
          disabled={!name.trim()}
          className="min-h-[56px] flex-1 rounded-xl bg-[var(--accent-green)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--accent-green-h)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] disabled:opacity-40 transition-all"
        >
          ✓ {formatPrompt('ui.yes', lang)}
        </button>
        <button
          id="fallback-cancel"
          type="button"
          onClick={onCancel}
          className="min-h-[56px] flex-1 rounded-xl border border-[var(--border-muted)] bg-[var(--bg-elevated)] px-6 py-3 text-lg font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] transition-all"
        >
          ✗ {formatPrompt('ui.no', lang)}
        </button>
      </div>
    </section>
  );
}
