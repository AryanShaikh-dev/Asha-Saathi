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
      className={`min-h-[44px] min-w-[56px] rounded-xl border px-4 py-2 text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 ${
        active
          ? 'border-neutral-500 bg-neutral-800 text-neutral-100'
          : 'border-neutral-700 bg-neutral-900 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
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
  const [childAgeMonths, setChildAgeMonths] = useState<string>(
    base.childAgeMonths !== null && base.childAgeMonths !== undefined
      ? String(base.childAgeMonths)
      : ''
  );

  const handleSubmit = () => {
    if (!name.trim()) return;
    const parsedAge = childAgeMonths.trim() !== '' ? Number.parseInt(childAgeMonths.trim(), 10) : null;
    onSubmit({
      ...base,
      beneficiaryName: name.trim(),
      visitType,
      childAgeMonths: parsedAge !== null && !Number.isNaN(parsedAge) ? parsedAge : base.childAgeMonths,
      vaccineDue: visitType === 'vaccination_followup' ? vaccineDue : null,
      nextVisitDate,
    });
  };

  return (
    <section
      aria-label="Fallback Picker"
      className="rounded-xl border border-neutral-800 bg-neutral-900/50 flex flex-col gap-5 p-5 animate-slide-up"
    >
      {/* Name input */}
      <div>
        <label htmlFor="fallback-name" className="block text-sm font-medium text-neutral-100">
          {formatPrompt('ui.fieldName', lang)}
        </label>
        <input
          id="fallback-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-4 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-500"
          placeholder="e.g. Sunita"
        />
      </div>

      {/* Child age (optional) */}
      <div>
        <label htmlFor="fallback-age" className="block text-sm font-medium text-neutral-100">
          {formatPrompt('ui.fieldAge', lang)}{' '}
          <span className="font-normal text-neutral-400">(optional)</span>
        </label>
        <input
          id="fallback-age"
          type="number"
          min={0}
          max={60}
          value={childAgeMonths}
          onChange={(e) => setChildAgeMonths(e.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-4 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-500"
          placeholder="months (0–60)"
        />
      </div>

      {/* Visit type */}
      <div>
        <p className="text-sm font-medium text-neutral-100">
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
          <p className="text-sm font-medium text-neutral-100">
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
        <p className="text-sm font-medium text-neutral-100">
          {formatPrompt('ui.fieldNextVisit', lang)}{' '}
          <span className="text-neutral-400 font-mono text-xs">({nextVisitDate})</span>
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
      <div className="flex gap-3 pt-4 border-t border-neutral-800">
        <button
          id="fallback-submit"
          type="button"
          onClick={handleSubmit}
          disabled={!name.trim()}
          className="h-12 flex-1 rounded-xl bg-neutral-100 px-6 text-sm sm:text-base font-medium text-neutral-900 hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-400 disabled:opacity-40 transition-all"
        >
          ✓ {formatPrompt('ui.yes', lang)}
        </button>
        <button
          id="fallback-cancel"
          type="button"
          onClick={onCancel}
          className="h-12 flex-1 rounded-xl border border-neutral-700 bg-transparent px-6 text-sm sm:text-base font-medium text-neutral-200 hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-all"
        >
          ✗ {formatPrompt('ui.no', lang)}
        </button>
      </div>
    </section>
  );
}
