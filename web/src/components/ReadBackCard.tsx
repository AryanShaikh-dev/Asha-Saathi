'use client';

import { ExtractedDraft } from '@/lib/extract';
import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';

export interface ReadBackCardProps {
  draft: ExtractedDraft;
  lang: PromptLanguage;
  showConfirmButtons: boolean;
  disabled?: boolean;
  onConfirmYes: () => void;
  onConfirmNo: () => void;
}

export function ReadBackCard({
  draft,
  lang,
  showConfirmButtons,
  disabled = false,
  onConfirmYes,
  onConfirmNo,
}: ReadBackCardProps) {
  const visitTypeText = draft.visitType
    ? formatPrompt(`visitType_${draft.visitType}` as PromptKey, lang)
    : '—';

  return (
    <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-slate-900">
          {formatPrompt('ui.extractedTitle', lang)}
        </h2>
        {draft.referralFlag && (
          <span className="rounded-lg bg-red-100 px-3 py-1 text-sm font-bold text-red-800">
            ⚠ {formatPrompt('ui.referralBadge', lang)}
          </span>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-sm font-medium text-slate-600">
            {formatPrompt('ui.fieldName', lang)}
          </dt>
          <dd className="text-lg font-semibold text-slate-900">{draft.beneficiaryName ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-600">
            {formatPrompt('ui.fieldVisitType', lang)}
          </dt>
          <dd className="text-lg font-semibold text-slate-900">{visitTypeText}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-600">
            {formatPrompt('ui.fieldAge', lang)}
          </dt>
          <dd className="text-lg font-semibold text-slate-900">
            {draft.childAgeMonths !== null
              ? formatPrompt('readBackAge', lang, { age: draft.childAgeMonths })
              : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-slate-600">
            {formatPrompt('ui.fieldNextVisit', lang)}
          </dt>
          <dd className="text-lg font-semibold text-slate-900">{draft.nextVisitDate ?? '—'}</dd>
        </div>
        {draft.topic && (
          <div>
            <dt className="text-sm font-medium text-slate-600">
              {formatPrompt('ui.fieldTopic', lang)}
            </dt>
            <dd className="text-lg font-semibold text-slate-900">{draft.topic}</dd>
          </div>
        )}
        {draft.vaccineDue && (
          <div>
            <dt className="text-sm font-medium text-slate-600">
              {formatPrompt('ui.fieldVaccine', lang)}
            </dt>
            <dd className="text-lg font-semibold text-slate-900">{draft.vaccineDue}</dd>
          </div>
        )}
      </dl>

      {showConfirmButtons && (
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onConfirmYes}
            disabled={disabled}
            className="min-h-[56px] min-w-[56px] flex-1 rounded-xl bg-emerald-700 px-6 py-3 text-lg font-bold text-white hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-50"
          >
            {formatPrompt('ui.yes', lang)}
          </button>
          <button
            type="button"
            onClick={onConfirmNo}
            disabled={disabled}
            className="min-h-[56px] min-w-[56px] flex-1 rounded-xl border border-slate-300 bg-slate-100 px-6 py-3 text-lg font-bold text-slate-900 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-50"
          >
            {formatPrompt('ui.no', lang)}
          </button>
        </div>
      )}
    </section>
  );
}
