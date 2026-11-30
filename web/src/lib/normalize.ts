import {
  NUMBER_WORDS,
  RELATIVE_DAY_OFFSETS,
  VACCINE_SYNONYMS,
  WEEKDAYS,
} from '@/data/dictionaries';
import {
  fuzzyMatch,
  VACCINE_FUZZY_CANDIDATES,
  WEEKDAY_FUZZY_CANDIDATES,
} from '@/lib/fuzzy';

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

export function devanagariToAsciiDigits(input: string): string {
  return input.replace(/[\u0966-\u096F]/g, (ch) => {
    const idx = DEVANAGARI_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

export function normalizeText(input: string): string {
  const ascii = devanagariToAsciiDigits(input);
  const cleaned = ascii.replace(/\s+/g, ' ').trim();
  if (!cleaned || !/[A-Za-z0-9\u0900-\u097F]/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

export function replaceNumberWords(input: string): string {
  const tokens = input.split(/\s+/);
  return tokens
    .map((tok) => {
      const bare = tok.toLowerCase().replace(/^[.,!?;:()]+|[.,!?;:()]+$/g, '');
      const num = NUMBER_WORDS[bare];
      return num !== undefined ? String(num) : tok;
    })
    .join(' ');
}

export interface AgeExtractionResult {
  ageMonths: number | null;
  outOfRange: boolean;
}

export function extractAgeInMonths(input: string): AgeExtractionResult {
  const normalized = normalizeText(input);
  if (!normalized) {
    return { ageMonths: null, outOfRange: false };
  }
  const withDigits = replaceNumberWords(normalized);

  const monthMatch = withDigits.match(
    /(\d+)\s*(?:mahine|mahina|mahinyacha|mahinyachi|mahinyanch|months?|महिने|महीने|महीना|महिन्यांचं|महिन्यांचा|महिन्याची|महिन्याचे|मैंनेच़|मैंनेच|मैंने|मैने)/i
  );
  if (monthMatch?.[1]) {
    const val = Number.parseInt(monthMatch[1], 10);
    if (val < 0 || val > 60) {
      return { ageMonths: null, outOfRange: true };
    }
    return { ageMonths: val, outOfRange: false };
  }

  const yearMatch = withDigits.match(/(\d+)\s*(?:saal|varsh|varsha|years?|yrs?|साल|वर्ष)/i);
  if (yearMatch?.[1]) {
    const months = Number.parseInt(yearMatch[1], 10) * 12;
    if (months < 0 || months > 60) {
      return { ageMonths: null, outOfRange: true };
    }
    return { ageMonths: months, outOfRange: false };
  }

  return { ageMonths: null, outOfRange: false };
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysUtc(referenceDate: Date, days: number): Date {
  return new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate() + days
    )
  );
}

export function nextWeekdayDate(weekdayIndex: number, referenceDate: Date): string {
  const currentDay = referenceDate.getUTCDay();
  const diff = (weekdayIndex - currentDay + 7) % 7;
  const daysToAdd = diff === 0 ? 7 : diff;
  return formatIsoDateUtc(addDaysUtc(referenceDate, daysToAdd));
}

export function nextDayOfMonthDate(day: number, referenceDate: Date): string | null {
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return null;
  }

  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth();
  const todayDay = referenceDate.getUTCDate();

  const targetMonthOffset = day > todayDay ? 0 : 1;
  const candidate = new Date(Date.UTC(year, month + targetMonthOffset, day));
  if (candidate.getUTCDate() !== day) {
    return null;
  }
  return formatIsoDateUtc(candidate);
}

export function normalizeNextVisitDate(input: string, referenceDate: Date): string | null {
  const normalized = normalizeText(input);
  if (!normalized) {
    return null;
  }

  const isoMatch = normalized.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch?.[1]) {
    const parsed = new Date(`${isoMatch[1]}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime()) && formatIsoDateUtc(parsed) === isoMatch[1]) {
      return isoMatch[1];
    }
  }

  const tarikhMatch = normalized.match(/(\d{1,2})\s*(?:tarikh|tareekh|तारीख|तारखेला)/i);
  if (tarikhMatch?.[1]) {
    const day = Number.parseInt(tarikhMatch[1], 10);
    return nextDayOfMonthDate(day, referenceDate);
  }

  const tokens = normalized.toLowerCase().split(/\s+/);
  let hasToday = false;
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.,!?;:()]+|[.,!?;:()]+$/g, '');
    if (tok in WEEKDAYS) {
      const weekday = WEEKDAYS[tok]!;
      return nextWeekdayDate(weekday, referenceDate);
    }
    if (tok in RELATIVE_DAY_OFFSETS) {
      const offset = RELATIVE_DAY_OFFSETS[tok]!;
      if (offset === 0) {
        hasToday = true;
      } else {
        return formatIsoDateUtc(addDaysUtc(referenceDate, offset));
      }
    }
  }

  if (hasToday) {
    return formatIsoDateUtc(referenceDate);
  }

  // Fuzzy weekday fallback for Whisper phonetic drift (e.g. "सुक्रवारी" -> Friday)
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.,!?;:()]+|[.,!?;:()]+$/g, '');
    if (tok.length < 5) continue;
    const fuzzy = fuzzyMatch(tok, WEEKDAY_FUZZY_CANDIDATES);
    if (fuzzy && fuzzy.score >= 0.75) {
      const weekday = WEEKDAYS[fuzzy.value.toLowerCase()];
      if (weekday !== undefined) {
        return nextWeekdayDate(weekday, referenceDate);
      }
    }
  }

  if (
    /(?:next\s+month|agle\s+mahine|pudhchya\s+mahinyat|पुढच्या\s+महिन्यात|पूड़चा\s+मैंनेच|अगले\s+महीने)/i.test(
      normalized
    )
  ) {
    const nextMonth = new Date(
      Date.UTC(
        referenceDate.getUTCFullYear(),
        referenceDate.getUTCMonth() + 1,
        referenceDate.getUTCDate()
      )
    );
    return formatIsoDateUtc(nextMonth);
  }

  return null;
}

export function normalizeVaccine(input: string): string | null {
  const normalized = normalizeText(input);
  if (!normalized) return null;

  const tokens = normalized.toLowerCase().split(/\s+/);
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.,!?;:()]+|[.,!?;:()]+$/g, '');
    const mapped = VACCINE_SYNONYMS[tok];
    if (mapped) {
      return mapped;
    }
  }

  // Fuzzy fallback for Whisper phonetic drift (e.g. "पंता" -> "Pentavalent")
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.,!?;:()]+|[.,!?;:()]+$/g, '');
    if (tok.length < 4) continue;
    const fuzzy = fuzzyMatch(tok, VACCINE_FUZZY_CANDIDATES);
    if (fuzzy && fuzzy.score >= 0.75) {
      return fuzzy.value;
    }
  }
  return null;
}
