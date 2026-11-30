'use client';

import { useState } from 'react';
import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { VisitRecordDto } from '@/lib/recordsRepo';

export interface RecordListProps {
  records: VisitRecordDto[];
  lang: PromptLanguage;
  onDelete?: (id: string) => Promise<void>;
  onExportCsv?: () => void;
}

function VisitTypePill({ visitType, lang }: { visitType: VisitRecordDto['visitType']; lang: PromptLanguage }) {
  const colors: Record<string, string> = {
    pregnancy_checkup: 'bg-yellow-900/20 text-yellow-400',
    newborn_visit: 'bg-neutral-800 text-neutral-300',
    vaccination_followup: 'bg-green-900/20 text-green-400',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${colors[visitType] ?? 'bg-neutral-800 text-neutral-400'}`}
    >
      {formatPrompt(`visitType_${visitType}` as PromptKey, lang)}
    </span>
  );
}

export function RecordList({ records, lang, onDelete, onExportCsv }: RecordListProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteClick = (id: string) => {
    setPendingDeleteId(id);
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    setPendingDeleteId(null);
    if (onDelete) await onDelete(id);
    setDeletingId(null);
  };

  return (
    <section
      className="animate-fade-in"
      aria-label={formatPrompt('ui.savedTitle', lang)}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-base sm:text-lg font-semibold text-neutral-100">
          {formatPrompt('ui.savedTitle', lang)}
          {records.length > 0 && (
            <span className="ml-2 rounded-md bg-neutral-800 px-2 py-0.5 text-xs font-medium text-neutral-300">
              {records.length}
            </span>
          )}
        </h2>
        {records.length > 0 && onExportCsv && (
          <button
            id="export-csv-btn"
            type="button"
            onClick={onExportCsv}
            className="flex items-center gap-1.5 min-h-[38px] rounded-xl border border-neutral-700 bg-transparent px-4 py-1.5 text-xs sm:text-sm font-medium text-neutral-200 hover:bg-neutral-800 transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500"
            aria-label={formatPrompt('ui.exportCsv', lang)}
          >
            <span aria-hidden="true">⬇</span> {formatPrompt('ui.exportCsv', lang)}
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/40 py-8 text-center">
          <span className="text-3xl opacity-40" aria-hidden="true">📋</span>
          <p className="text-sm text-neutral-400">{formatPrompt('ui.noSavedRecords', lang)}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label="Visit records list">
          {records.map((rec, idx) => (
            <li
              key={rec.id}
              id={`record-${idx + 1}`}
              className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4 transition-all hover:border-neutral-600 animate-fade-in"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                {/* Main info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <p className="text-sm font-medium text-neutral-100 truncate">
                      {rec.beneficiaryName}
                    </p>
                    {rec.referralFlag && (
                      <span
                        role="img"
                        aria-label="Danger sign - referral needed"
                        className="rounded-md bg-red-900/30 px-2 py-0.5 text-xs font-medium text-red-300"
                      >
                        ⚠ {formatPrompt('ui.referralBadge', lang)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    <VisitTypePill visitType={rec.visitType} lang={lang} />
                    {rec.vaccineDue && (
                      <span className="text-xs text-neutral-300">💉 {rec.vaccineDue}</span>
                    )}
                    <span className="text-neutral-400">
                      📅 {rec.nextVisitDate}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1.5">
                    {new Date(rec.createdAt).toLocaleString()}
                  </p>
                </div>

                {/* Delete button / confirm */}
                <div className="flex items-center gap-2 shrink-0">
                  {pendingDeleteId === rec.id ? (
                    <div className="flex flex-col items-end gap-1.5 animate-slide-up">
                      <p className="text-xs text-red-300 font-medium">
                        {formatPrompt('ui.deleteConfirm', lang)}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          id={`confirm-delete-${idx + 1}`}
                          onClick={() => void handleConfirmDelete(rec.id)}
                          className="min-h-[34px] rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-1 text-xs font-medium text-red-300 hover:bg-red-900/40 transition-all focus:outline-none focus:ring-2 focus:ring-red-500"
                          aria-label={`${formatPrompt('ui.confirmDelete', lang)} ${rec.beneficiaryName}`}
                        >
                          {formatPrompt('ui.confirmDelete', lang)}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-neutral-700 bg-transparent px-3 py-1 text-xs font-medium text-neutral-300 hover:bg-neutral-800 transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500"
                        >
                          {formatPrompt('ui.cancelDelete', lang)}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      id={`delete-record-${idx + 1}`}
                      onClick={() => handleDeleteClick(rec.id)}
                      disabled={deletingId === rec.id}
                      aria-label={`${formatPrompt('ui.deleteRecord', lang)} ${rec.beneficiaryName}`}
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-neutral-800 bg-transparent px-2.5 py-1 text-xs font-medium text-neutral-400 hover:border-red-900/60 hover:text-red-300 transition-all focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-30"
                    >
                      {deletingId === rec.id ? '...' : '🗑'}
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
