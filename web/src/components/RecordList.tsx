'use client';

import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { VisitRecordDto } from '@/lib/recordsRepo';

export interface RecordListProps {
  records: VisitRecordDto[];
  lang: PromptLanguage;
}

export function RecordList({ records, lang }: RecordListProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">{formatPrompt('ui.savedTitle', lang)}</h2>
      {records.length === 0 ? (
        <p className="mt-3 text-base text-slate-600">{formatPrompt('ui.noSavedRecords', lang)}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-200">
          {records.map((rec) => (
            <li key={rec.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-lg font-semibold text-slate-900">{rec.beneficiaryName}</p>
                <p className="text-sm text-slate-600">
                  {formatPrompt(`visitType_${rec.visitType}` as PromptKey, lang)} •{' '}
                  {rec.nextVisitDate}
                </p>
              </div>
              {rec.referralFlag && (
                <span className="rounded-lg bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">
                  ⚠ {formatPrompt('ui.referralBadge', lang)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
