import { distance } from 'fastest-levenshtein';

const VOWELS: Record<string, string> = {
  अ: 'a',
  आ: 'a',
  इ: 'i',
  ई: 'i',
  उ: 'u',
  ऊ: 'u',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  ऋ: 'ri',
};

const MATRAS: Record<string, string> = {
  'ा': 'a',
  'ि': 'i',
  'ी': 'i',
  'ु': 'u',
  'ू': 'u',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ृ': 'ri',
  'ॅ': 'e',
  'ॉ': 'o',
};

const CONSONANTS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ञ: 'n',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  ळ: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
  क्ष: 'ksh',
  त्र: 'tr',
  ज्ञ: 'gy',
};

const VIRAMA = '्';
const ANUSVARA = 'ं';
const CHANDRABINDU = 'ँ';

export function devanagariToLatin(input: string): string {
  const chars = Array.from(input);
  let out = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (ch in VOWELS) {
      out += VOWELS[ch];
      continue;
    }
    if (ch in CONSONANTS) {
      out += CONSONANTS[ch];
      const next = chars[i + 1];
      if (next === VIRAMA) {
        i++;
      } else if (next && next in MATRAS) {
        out += MATRAS[next];
        i++;
      } else if (next && next !== ' ' && next !== ANUSVARA && next !== CHANDRABINDU) {
        out += 'a';
      } else if (next === ANUSVARA || next === CHANDRABINDU) {
        out += 'a';
      }
      continue;
    }
    if (ch === ANUSVARA || ch === CHANDRABINDU) {
      out += 'n';
      continue;
    }
    if (ch in MATRAS) {
      out += MATRAS[ch];
      continue;
    }
    out += ch;
  }

  return out;
}

export function normalizeForFuzzy(input: string): string {
  const transliterated = devanagariToLatin(input);
  return transliterated
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function similarity(a: string, b: string): number {
  const na = normalizeForFuzzy(a);
  const nb = normalizeForFuzzy(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  return Math.max(0, 1 - distance(na, nb) / maxLen);
}

export interface FuzzyMatchResult<T extends string = string> {
  value: T;
  score: number;
  needsConfirm: boolean;
}

export function fuzzyMatch<T extends string>(
  input: string,
  candidates: readonly { value: T; aliases: readonly string[] }[]
): FuzzyMatchResult<T> | null {
  const normInput = normalizeForFuzzy(input);
  if (!normInput) return null;

  let best: { value: T; score: number } | null = null;

  for (const candidate of candidates) {
    for (const alias of candidate.aliases) {
      const score = similarity(normInput, alias);
      if (!best || score > best.score) {
        best = { value: candidate.value, score };
      }
    }
  }

  if (!best || best.score < 0.6) {
    return null;
  }

  return {
    value: best.value,
    score: best.score,
    needsConfirm: best.score < 0.85,
  };
}

export const VACCINE_FUZZY_CANDIDATES = [
  { value: 'Pentavalent', aliases: ['pentavalent', 'penta', 'pentawalent', 'pentavelent'] },
  { value: 'BCG', aliases: ['bcg', 'bisiji'] },
  { value: 'OPV', aliases: ['opv', 'polio'] },
  { value: 'MR', aliases: ['mr', 'measles', 'gover'] },
] as const;

export const VISIT_TYPE_FUZZY_CANDIDATES = [
  {
    value: 'pregnancy_checkup' as const,
    aliases: ['pregnancy checkup', 'garbhavati', 'garodar', 'anc checkup'],
  },
  {
    value: 'newborn_visit' as const,
    aliases: ['newborn visit', 'navjat', 'newborn'],
  },
  {
    value: 'vaccination_followup' as const,
    aliases: ['vaccination followup', 'vaccination', 'lasikaran', 'laseekaran', 'tikakaran'],
  },
];

export const WEEKDAY_FUZZY_CANDIDATES = [
  { value: 'Monday', aliases: ['monday', 'somvar', 'somwar'] },
  { value: 'Tuesday', aliases: ['tuesday', 'mangalvar', 'mangalwar'] },
  { value: 'Wednesday', aliases: ['wednesday', 'budhvar', 'budhwar'] },
  { value: 'Thursday', aliases: ['thursday', 'guruvar', 'guruwar'] },
  { value: 'Friday', aliases: ['friday', 'shukravar', 'shukrawar'] },
  { value: 'Saturday', aliases: ['saturday', 'shanivar', 'shaniwar'] },
  { value: 'Sunday', aliases: ['sunday', 'ravivar', 'raviwar'] },
] as const;

export interface NameCheckResult {
  accepted: string;
  needsConfirm: boolean;
  suggestion: string | null;
}

export function checkBeneficiaryName(
  name: string,
  sttConfidence: number,
  existingNames: readonly string[]
): NameCheckResult {
  const normName = normalizeForFuzzy(name);
  let bestSaved: { original: string; score: number } | null = null;

  for (const saved of existingNames) {
    const score = similarity(normName, saved);
    if (!bestSaved || score > bestSaved.score) {
      bestSaved = { original: saved, score };
    }
  }

  if (bestSaved && bestSaved.score === 1) {
    return {
      accepted: bestSaved.original,
      needsConfirm: sttConfidence < 0.85,
      suggestion: null,
    };
  }

  if (bestSaved && bestSaved.score >= 0.75) {
    return {
      accepted: name,
      needsConfirm: true,
      suggestion: bestSaved.original,
    };
  }

  return {
    accepted: name,
    needsConfirm: sttConfidence < 0.85,
    suggestion: null,
  };
}
