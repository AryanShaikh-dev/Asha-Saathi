import { z } from 'zod';

export type QueryIntent =
  | { type: 'COUNT_VISITS'; period: 'today' | 'yesterday' | 'this_week' | 'last_week' }
  | { type: 'NEXT_VISIT'; name?: string }
  | { type: 'LIST_REFERRALS' }
  | { type: 'LIST_DUE_VACCINES' }
  | { type: 'UNKNOWN' };

/** DTO used to answer queries */
export interface QueryResult {
  intent: QueryIntent;
  answer: string; // spoken/displayed answer
  count?: number;
  records?: Array<{ name: string; date: string; vaccine?: string }>;
}

export const QueryRequestSchema = z.object({
  transcript: z.string().trim().min(1).max(1000),
  language: z.enum(['mr', 'hi', 'en']).default('mr'),
});
export type QueryRequestInput = z.infer<typeof QueryRequestSchema>;

// ─── Keyword tables ────────────────────────────────────────────────────────

const TODAY_TOKENS = new Set([
  'aaj', 'today', 'आज', 'आजच्या', 'आजचा',
  'आज की', 'आज का',
]);

const YESTERDAY_TOKENS = new Set([
  'kal', 'yesterday', 'काल', 'कालच्या', 'कालचा',
  'कल', 'कल की',
]);

// Past tense markers in Marathi/Hindi
const PAST_TENSE_TOKENS = new Set([
  'thi', 'thi.', 'hoti', 'hota', 'huaab', 'keli', 'केली', 'होती', 'होता',
  'झाल्या', 'हुई', 'हुए',
]);

const THIS_WEEK_TOKENS = new Set([
  'this week', 'is hafte', 'ya aathavdyat', 'या आठवड्यात',
  'इस हफ्ते', 'इस सप्ताह',
]);

const LAST_WEEK_TOKENS = new Set([
  'last week', 'pichhle hafte', 'magchya aathavdyat', 'मागच्या आठवड्यात',
  'पिछले हफ्ते', 'पिछले सप्ताह',
]);

const COUNT_TOKENS = new Set([
  'kitni', 'kiti', 'how many', 'count', 'total', 'किती', 'कितनी',
  'kiti bhet', 'kiti visits', 'किती भेटी', 'कितनी विजिट',
]);

const REFERRAL_TOKENS = new Set([
  'referral', 'refer', 'danger', 'खतरा', 'धोका',
  'pathva', 'paathva', 'पाठव', 'संदर्भित',
]);

const VACCINE_QUERY_TOKENS = new Set([
  'vaccine', 'las', 'tika', 'लस', 'टीका', 'vaccination',
  'due vaccine', 'pending vaccine', 'due', 'pending',
]);

const NEXT_VISIT_TRIGGERS = [
  'next visit', 'pudchi bhet', 'agli visit', 'पुढची भेट', 'अगली विजिट',
  'kab aau', 'kab ayegi', 'पुढची', 'अगली', 'upcoming',
];

const QUERY_STOP_WORDS = new Set([
  'when', 'what', 'who', 'which', 'is', 'are', 'the', 'for', 'of', 'on', 'a',
  'kadhi', 'kadi', 'kadhiche', 'konachi', 'koni', 'aahe', 'ahe', 'aahet', 'ahet',
  'kab', 'kiska', 'kiski', 'kiske', 'hai', 'hain', 'kaun', 'kya',
  'कधी', 'कदि', 'कोणाची', 'कोणाचा', 'कोणती', 'कोण', 'काय', 'आहे', 'आहेत',
  'कब', 'किसकी', 'किसका', 'कौन', 'क्या', 'है', 'हैं', 'की', 'का', 'के', 'साठी',
]);

function containsAny(lower: string, tokens: Set<string> | ReadonlyArray<string>): boolean {
  const arr = tokens instanceof Set ? Array.from(tokens) : tokens;
  for (const tok of arr) {
    if (lower.includes(tok)) return true;
  }
  return false;
}

function cleanCandidateName(raw: string): string | null {
  const tokens = raw
    .replace(/[.,!?।]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !QUERY_STOP_WORDS.has(t.toLowerCase()));
  if (tokens.length === 0) return null;
  return tokens[0]!;
}

function extractNameAfterKeyword(text: string): string | null {
  // Try "<name> chi/ki next visit" first, then "next visit for <name>"
  const patterns = [
    /([A-Za-z\u0900-\u097F]{2,})\s*(?:ki|cha|chi|ची|चा|चे|का|के|की)\s*(?:next visit|pudchi bhet|agli visit|पुढची भेट|अगली विजिट)/i,
    /(?:next visit|pudchi bhet|agli visit|पुढची भेट|अगली विजिट)\s+(?:for|of|ke liye|साठी|के लिए)?\s*([A-Za-z\u0900-\u097F]{2,}(?:\s+[A-Za-z\u0900-\u097F]{2,})?)/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) {
      const cleaned = cleanCandidateName(m[1]);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

/** Parse a free-form query transcript into a structured intent. Pure function. */
export function parseQueryIntent(transcript: string): QueryIntent {
  const lower = transcript.toLowerCase().trim();

  // Referrals
  if (containsAny(lower, REFERRAL_TOKENS)) {
    return { type: 'LIST_REFERRALS' };
  }

  // Vaccine queries
  if (containsAny(lower, VACCINE_QUERY_TOKENS)) {
    return { type: 'LIST_DUE_VACCINES' };
  }

  // Next visit (general or for a specific person)
  const hasNextVisitTrigger = NEXT_VISIT_TRIGGERS.some((t) => lower.includes(t));
  if (hasNextVisitTrigger) {
    const name = extractNameAfterKeyword(transcript);
    return name ? { type: 'NEXT_VISIT', name } : { type: 'NEXT_VISIT' };
  }

  // Count visits
  if (containsAny(lower, COUNT_TOKENS)) {
    // Determine period using tense markers to resolve "kal"
    const isPast = containsAny(lower, PAST_TENSE_TOKENS);

    if (containsAny(lower, LAST_WEEK_TOKENS)) {
      return { type: 'COUNT_VISITS', period: 'last_week' };
    }
    if (containsAny(lower, THIS_WEEK_TOKENS)) {
      return { type: 'COUNT_VISITS', period: 'this_week' };
    }
    if (containsAny(lower, YESTERDAY_TOKENS) || (containsAny(lower, new Set(['kal', 'काल', 'कल'])) && isPast)) {
      return { type: 'COUNT_VISITS', period: 'yesterday' };
    }
    if (containsAny(lower, TODAY_TOKENS)) {
      return { type: 'COUNT_VISITS', period: 'today' };
    }
    // Default to today
    return { type: 'COUNT_VISITS', period: 'today' };
  }

  return { type: 'UNKNOWN' };
}

/** Build a human-readable spoken answer for a count result */
export function buildCountAnswer(
  count: number,
  period: 'today' | 'yesterday' | 'this_week' | 'last_week',
  language: 'mr' | 'hi' | 'en'
): string {
  const periodLabels: Record<string, Record<'mr' | 'hi' | 'en', string>> = {
    today: { mr: 'आज', hi: 'आज', en: 'today' },
    yesterday: { mr: 'काल', hi: 'कल', en: 'yesterday' },
    this_week: { mr: 'या आठवड्यात', hi: 'इस हफ्ते', en: 'this week' },
    last_week: { mr: 'मागच्या आठवड्यात', hi: 'पिछले हफ्ते', en: 'last week' },
  };

  const label = periodLabels[period]?.[language] ?? period;

  if (language === 'en') {
    return `You made ${count} visit${count !== 1 ? 's' : ''} ${label}.`;
  }
  if (language === 'hi') {
    return `${label} आपने ${count} विजिट की${count !== 1 ? 'ं' : ''}.`;
  }
  // mr default
  return `${label} ${count} भेट${count !== 1 ? 'ी' : ''} झाल्या.`;
}
