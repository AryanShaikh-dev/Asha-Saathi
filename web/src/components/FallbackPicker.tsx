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
      className="flex flex-col gap-4 rounded-2xl border border-amber-300 bg-white p-5 shadow-sm"
    >
      <div>
        <label htmlFor="fallback-name" className="block text-base font-bold text-slate-900">
          {formatPrompt('ui.fieldName', lang)}
        </label>
        <input
          id="fallback-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 min-h-[56px] w-full rounded-xl border border-slate-300 px-4 text-lg text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        />
      </div>

      <div>
        <p className="text-base font-bold text-slate-900">
          {formatPrompt('ui.fieldVisitType', lang)}
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {VISIT_TYPES.map((vt) => (
            <button
              key={vt}
              type="button"
              onClick={() => setVisitType(vt)}
              aria-pressed={visitType === vt}
              className={`min-h-[56px] rounded-xl border px-3 py-2 text-base font-semibold ${
                visitType === vt
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-300 bg-slate-50 text-slate-900'
              }`}
            >
              {formatPrompt(`visitType_${vt}` as PromptKey, lang)}
            </button>
          ))}
        </div>
      </div>

      {visitType === 'vaccination_followup' && (
        <div>
          <p className="text-base font-bold text-slate-900">
            {formatPrompt('ui.fieldVaccine', lang)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {VACCINES.map((vac) => (
              <button
                key={vac}
                type="button"
                onClick={() => setVaccineDue(vac)}
                aria-pressed={vaccineDue === vac}
                className={`min-h-[56px] min-w-[72px] rounded-xl border px-4 py-2 text-base font-semibold ${
                  vaccineDue === vac
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-900'
                }`}
              >
                {vac}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="text-base font-bold text-slate-900">
          {formatPrompt('ui.fieldNextVisit', lang)} ({nextVisitDate})
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DATE_CHOICES.map((dc) => {
            const resolved = normalizeNextVisitDate(dc.value, new Date()) ?? nextVisitDate;
            const selected = nextVisitDate === resolved;
            return (
              <button
                key={dc.value}
                type="button"
                onClick={() => setNextVisitDate(resolved)}
                aria-pressed={selected}
                className={`min-h-[56px] min-w-[64px] rounded-xl border px-3 py-2 text-base font-semibold ${
                  selected
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-900'
                }`}
              >
                {dc.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!name.trim()}
          className="min-h-[56px] flex-1 rounded-xl bg-emerald-700 px-6 py-3 text-lg font-bold text-white disabled:opacity-40"
        >
          {formatPrompt('ui.yes', lang)}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[56px] flex-1 rounded-xl border border-slate-300 bg-slate-100 px-6 py-3 text-lg font-bold text-slate-900"
        >
          {formatPrompt('ui.no', lang)}
        </button>
      </div>
    </section>
  );
}
