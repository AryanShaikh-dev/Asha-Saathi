import { normalizeNextVisitDate, normalizeVaccine } from '@/lib/normalize';

export type BasicIntent = 'YES' | 'NO' | 'UNKNOWN';

export type CorrectionField =
  'beneficiaryName' | 'visitType' | 'nextVisitDate' | 'vaccineDue' | 'childAgeMonths';

export type ParsedIntent =
  | { type: 'YES' }
  | { type: 'NO' }
  | { type: 'REPEAT' }
  | { type: 'CANCEL' }
  | { type: 'CORRECTION_REQUEST'; field: CorrectionField | null }
  | {
      type: 'CORRECTION';
      field: CorrectionField;
      value: string;
      normalizedValue?: string;
    }
  | { type: 'UNKNOWN' };

const YES_PHRASES = ['theek hai', 'thik hai', 'ठीक आहे', 'ठीक है'];
const YES_TOKENS = new Set([
  'haan',
  'han',
  'ha',
  'हाँ',
  'हां',
  'होय',
  'hoy',
  'barobar',
  'बरोबर',
  'yes',
  'ji',
  'जी',
]);

const NO_TOKENS = new Set(['nahi', 'nahin', 'नाही', 'नहीं', 'nako', 'नको', 'galat', 'गलत', 'no']);

const REPEAT_PHRASES = [
  'phir se bolo',
  'fir se bolo',
  'dobara bolo',
  'पुन्हा सांगा',
  'फिर से बोलो',
  'repeat',
];

const CANCEL_PHRASES = ['raho dijiye', 'rahne do', 'राहू दे', 'रद्द करा', 'बंद करा', 'cancel'];

const WHISPER_FILLERS = new Set([
  'thank you',
  'thank you.',
  'thanks',
  'thanks.',
  'bye',
  '...',
  '.',
]);

const FIELD_KEYWORDS: Record<CorrectionField, readonly string[]> = {
  beneficiaryName: ['naam', 'name', 'नाव', 'नाम'],
  nextVisitDate: ['tarikh', 'tareekh', 'date', 'तारीख', 'तारखेला', 'दिवस', 'दिन'],
  vaccineDue: ['vaccine', 'las', 'lasa', 'tika', 'लस', 'टीका'],
  visitType: ['visit', 'type', 'प्रकार', 'भेट'],
  childAgeMonths: ['age', 'umar', 'mahine', 'वय', 'उम्र'],
};

const CHANGE_KEYWORDS = ['badlo', 'badalna', 'change', 'बदला', 'बदलो', 'सुधारा'];

function detectFieldKeyword(text: string): CorrectionField | null {
  const lower = text.toLowerCase();
  for (const [field, keywords] of Object.entries(FIELD_KEYWORDS) as [
    CorrectionField,
    readonly string[],
  ][]) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return field;
    }
  }
  return null;
}

export function parseBasicIntent(input: string): BasicIntent {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) {
    return 'UNKNOWN';
  }

  let hasYes = YES_PHRASES.some((phrase) => cleaned.includes(phrase));
  let hasNo = false;

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.replace(/^[.,!?;:()'"-]+|[.,!?;:()'"-]+$/g, ''))
    .filter(Boolean);

  for (const tok of tokens) {
    if (YES_TOKENS.has(tok)) hasYes = true;
    if (NO_TOKENS.has(tok)) hasNo = true;
  }

  if (hasYes && hasNo) {
    return 'UNKNOWN';
  }
  if (hasYes) {
    return 'YES';
  }
  if (hasNo) {
    return 'NO';
  }
  return 'UNKNOWN';
}

export function parseIntent(input: string, options: { referenceDate?: Date } = {}): ParsedIntent {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();
  const refDate = options.referenceDate ?? new Date();

  if (!trimmed || /^[.\s,!?;:-]+$/.test(trimmed) || WHISPER_FILLERS.has(lower)) {
    return { type: 'UNKNOWN' };
  }

  if (REPEAT_PHRASES.some((p) => lower.includes(p))) {
    return { type: 'REPEAT' };
  }

  if (CANCEL_PHRASES.some((p) => lower.includes(p))) {
    return { type: 'CANCEL' };
  }

  // Explicit name correction: "naam Sunita hai" / "नाव सुनिता आहे"
  const nameMatch = trimmed.match(
    /(?:naam|name|नाव|नाम)\s+([A-Za-z\u0900-\u097F]{2,})(?:\s+(?:hai|aahe|आहे|है))?/i
  );
  if (nameMatch?.[1]) {
    return {
      type: 'CORRECTION',
      field: 'beneficiaryName',
      value: nameMatch[1],
    };
  }

  // Pattern "X nahi Y" / "X नाही Y" / "X not Y"
  const contrastMatch = trimmed.match(
    /^.+?\s+(?:nahi|nahin|नाही|नहीं|nako|नको|not)\s+([A-Za-z0-9\u0900-\u097F]+)$/i
  );
  if (contrastMatch?.[1]) {
    const newValue = contrastMatch[1].trim();
    const normDate = normalizeNextVisitDate(newValue, refDate);
    if (normDate) {
      return {
        type: 'CORRECTION',
        field: 'nextVisitDate',
        value: newValue,
        normalizedValue: normDate,
      };
    }
    const normVaccine = normalizeVaccine(newValue);
    if (normVaccine) {
      return {
        type: 'CORRECTION',
        field: 'vaccineDue',
        value: normVaccine,
        normalizedValue: normVaccine,
      };
    }
  }

  // Correction request: e.g. "tarikh badlo" or "haan lekin tarikh badlo"
  const hasChange = CHANGE_KEYWORDS.some((kw) => lower.includes(kw));
  const fieldKw = detectFieldKeyword(trimmed);
  if (hasChange) {
    return { type: 'CORRECTION_REQUEST', field: fieldKw };
  }

  const basic = parseBasicIntent(trimmed);
  if (basic === 'YES') return { type: 'YES' };
  if (basic === 'NO') return { type: 'NO' };
  return { type: 'UNKNOWN' };
}
