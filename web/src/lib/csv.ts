import { VisitRecordDto } from '@/lib/recordsRepo';

const CSV_COLUMNS = [
  'id',
  'createdAt',
  'beneficiaryName',
  'visitType',
  'childAgeMonths',
  'topic',
  'vaccineDue',
  'nextVisitDate',
  'dangerSigns',
  'referralFlag',
  'language',
  'source',
] as const;

/** Guard against CSV formula injection (=, +, -, @, TAB, CR) */
function sanitizeCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

/** Escape a cell value: wrap in quotes if it contains comma, newline, or double-quote */
function escapeCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  const sanitized = sanitizeCell(str);
  if (/[",\n\r]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

function recordToCsvRow(record: VisitRecordDto): string {
  const dangerSignsStr = record.dangerSigns.join(';');
  const cells = [
    record.id,
    record.createdAt,
    record.beneficiaryName,
    record.visitType,
    record.childAgeMonths !== null ? String(record.childAgeMonths) : '',
    record.topic ?? '',
    record.vaccineDue ?? '',
    record.nextVisitDate,
    dangerSignsStr,
    String(record.referralFlag),
    record.language,
    record.source,
  ];
  return cells.map(escapeCell).join(',');
}

/**
 * Build a UTF-8 CSV string with BOM so Devanagari opens correctly in Excel.
 * Returns the full CSV as a string (BOM prefix + header row + data rows).
 */
export function buildCsv(records: VisitRecordDto[]): string {
  const BOM = '\uFEFF';
  const header = CSV_COLUMNS.join(',');
  const rows = records.map(recordToCsvRow);
  return BOM + [header, ...rows].join('\r\n') + '\r\n';
}

export { CSV_COLUMNS };
