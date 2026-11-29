import {
  DANGER_SIGN_KEYWORDS,
  DangerSign,
  NEGATION_WORDS,
  VISIT_TYPE_KEYWORDS,
  VisitType,
} from '@/data/dictionaries';
import {
  extractAgeInMonths,
  normalizeNextVisitDate,
  normalizeText,
  normalizeVaccine,
} from '@/lib/normalize';

export type ExtractableField =
  | 'beneficiaryName'
  | 'visitType'
  | 'childAgeMonths'
  | 'topic'
  | 'vaccineDue'
  | 'nextVisitDate'
  | 'dangerSigns';

export interface ExtractedDraft {
  beneficiaryName: string | null;
  visitType: VisitType | null;
  childAgeMonths: number | null;
  topic: string | null;
  vaccineDue: string | null;
  nextVisitDate: string | null;
  dangerSigns: DangerSign[];
  referralFlag: boolean;
  confidence: Partial<Record<ExtractableField, number>>;
  warnings: string[];
}

export interface ExtractOptions {
  referenceDate?: Date;
}

const STOP_NAMES = new Set([
  'aaj',
  'kal',
  'agli',
  'visit',
  'ghar',
  'ke',
  'ki',
  'ka',
  'bachcha',
  'hello',
  'आज',
  'काल',
  'उद्या',
]);

function tokenize(text: string): string[] {
  return text
    .split(/\s+/)
    .map((t) => t.replace(/^[.,!?;:()'"-]+|[.,!?;:()'"-]+$/g, ''))
    .filter(Boolean);
}

function extractBeneficiaryName(text: string): string | null {
  const latinHonorific = text.match(/\b([A-Za-z]{2,})\s+(?:tai|ben|bai|ji|didi|mata|devi)\b/i);
  if (latinHonorific?.[1]) {
    const candidate = latinHonorific[1];
    if (!STOP_NAMES.has(candidate.toLowerCase())) {
      return candidate.charAt(0).toUpperCase() + candidate.slice(1);
    }
  }

  const devanagariAttached = text.match(
    /([\u0900-\u097F]{2,}?)(?:बाईंच्या|ताईंच्या|बाईंची|ताईंची|ताई|बाई|बेन|जी)(?=\s|$|[.,!?])/
  );
  if (devanagariAttached?.[1] && !STOP_NAMES.has(devanagariAttached[1])) {
    return devanagariAttached[1];
  }

  const devanagariSeparate = text.match(/([\u0900-\u097F]{2,})\s+(?:ताई|बाई|बेन|जी)(?=\s|$|[.,!?])/);
  if (devanagariSeparate?.[1] && !STOP_NAMES.has(devanagariSeparate[1])) {
    return devanagariSeparate[1];
  }

  const explicitLatin = text.match(/\bnaam\s+([A-Za-z]{2,})\b/i);
  if (explicitLatin?.[1] && !STOP_NAMES.has(explicitLatin[1].toLowerCase())) {
    const c = explicitLatin[1];
    return c.charAt(0).toUpperCase() + c.slice(1);
  }

  const explicitDevanagari = text.match(/नाव\s+([\u0900-\u097F]{2,})/);
  if (explicitDevanagari?.[1] && !STOP_NAMES.has(explicitDevanagari[1])) {
    return explicitDevanagari[1];
  }

  return null;
}

function extractVisitType(text: string): VisitType | null {
  const lower = text.toLowerCase();
  const order: VisitType[] = ['pregnancy_checkup', 'newborn_visit', 'vaccination_followup'];
  for (const visitType of order) {
    for (const kw of VISIT_TYPE_KEYWORDS[visitType]) {
      if (lower.includes(kw.toLowerCase())) {
        return visitType;
      }
    }
  }
  return null;
}

function extractTopic(text: string, visitType: VisitType | null): string | null {
  const lower = text.toLowerCase();
  if (
    lower.includes('vaccination') ||
    lower.includes('vaccine') ||
    lower.includes('लसीकरण') ||
    lower.includes('टीकाकरण')
  ) {
    return 'vaccination';
  }
  if (lower.includes('anc') || lower.includes('checkup') || lower.includes('तपासणी')) {
    return 'ANC checkup';
  }
  if (visitType === 'newborn_visit') {
    return 'newborn care';
  }
  if (visitType === 'pregnancy_checkup') {
    return 'pregnancy checkup';
  }
  if (visitType === 'vaccination_followup') {
    return 'vaccination';
  }
  return null;
}

function extractDangerSigns(text: string): DangerSign[] {
  const tokens = tokenize(text).map((t) => t.toLowerCase());
  const negSet = new Set(NEGATION_WORDS.map((w) => w.toLowerCase()));
  const found: DangerSign[] = [];

  const signs: DangerSign[] = ['fever', 'breathing_difficulty', 'bleeding'];
  for (const sign of signs) {
    const keywords = DANGER_SIGN_KEYWORDS[sign];
    let matchedUnnegated = false;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i]!;
      const isMatch = keywords.some(
        (kw) => tok === kw.toLowerCase() || tok.includes(kw.toLowerCase())
      );
      if (!isMatch) continue;

      const start = Math.max(0, i - 2);
      const end = Math.min(tokens.length - 1, i + 2);
      let isNegated = false;
      for (let j = start; j <= end; j++) {
        if (negSet.has(tokens[j]!)) {
          isNegated = true;
          break;
        }
      }

      if (!isNegated) {
        matchedUnnegated = true;
        break;
      }
    }

    if (matchedUnnegated) {
      found.push(sign);
    }
  }

  return found;
}

export function extractFields(transcript: string, options: ExtractOptions = {}): ExtractedDraft {
  const referenceDate = options.referenceDate ?? new Date();
  const normalized = normalizeText(transcript);
  const warnings: string[] = [];
  const confidence: Partial<Record<ExtractableField, number>> = {};

  if (!normalized) {
    return {
      beneficiaryName: null,
      visitType: null,
      childAgeMonths: null,
      topic: null,
      vaccineDue: null,
      nextVisitDate: null,
      dangerSigns: [],
      referralFlag: false,
      confidence,
      warnings: ['no_fields_found'],
    };
  }

  const beneficiaryName = extractBeneficiaryName(normalized);
  if (beneficiaryName) confidence.beneficiaryName = 0.88;

  const visitType = extractVisitType(normalized);
  if (visitType) confidence.visitType = 0.9;

  const ageResult = extractAgeInMonths(normalized);
  if (ageResult.outOfRange) {
    warnings.push('age_out_of_range');
  }
  const childAgeMonths = ageResult.ageMonths;
  if (childAgeMonths !== null) confidence.childAgeMonths = 0.9;

  const topic = extractTopic(normalized, visitType);
  if (topic) confidence.topic = 0.85;

  const vaccineDue = normalizeVaccine(normalized);
  if (vaccineDue) confidence.vaccineDue = 0.92;

  const nextVisitClause = normalized.match(
    /(?:agli|next|pudchi|पुढची|अगली)\s+(?:visit|bhet|भेट|विजिट)\s+([^.!?]+)/i
  );
  const nextVisitDate =
    (nextVisitClause?.[1] ? normalizeNextVisitDate(nextVisitClause[1], referenceDate) : null) ??
    normalizeNextVisitDate(normalized, referenceDate);
  if (nextVisitDate) confidence.nextVisitDate = 0.9;

  const dangerSigns = extractDangerSigns(normalized);
  const referralFlag = dangerSigns.length > 0;
  if (dangerSigns.length > 0) confidence.dangerSigns = 0.9;

  const hasAnyField =
    beneficiaryName !== null ||
    visitType !== null ||
    childAgeMonths !== null ||
    topic !== null ||
    vaccineDue !== null ||
    nextVisitDate !== null ||
    dangerSigns.length > 0;

  if (!hasAnyField && warnings.length === 0) {
    warnings.push('no_fields_found');
  }

  return {
    beneficiaryName,
    visitType,
    childAgeMonths,
    topic,
    vaccineDue,
    nextVisitDate,
    dangerSigns,
    referralFlag,
    confidence,
    warnings,
  };
}

export function mergeDraft(existing: ExtractedDraft, incoming: ExtractedDraft): ExtractedDraft {
  const dangerSigns = Array.from(new Set([...existing.dangerSigns, ...incoming.dangerSigns]));
  const confidence: Partial<Record<ExtractableField, number>> = {
    ...existing.confidence,
    ...incoming.confidence,
  };
  const warnings = Array.from(new Set([...existing.warnings, ...incoming.warnings]));

  return {
    beneficiaryName: incoming.beneficiaryName ?? existing.beneficiaryName,
    visitType: incoming.visitType ?? existing.visitType,
    childAgeMonths: incoming.childAgeMonths ?? existing.childAgeMonths,
    topic: incoming.topic ?? existing.topic,
    vaccineDue: incoming.vaccineDue ?? existing.vaccineDue,
    nextVisitDate: incoming.nextVisitDate ?? existing.nextVisitDate,
    dangerSigns,
    referralFlag: dangerSigns.length > 0,
    confidence,
    warnings,
  };
}
