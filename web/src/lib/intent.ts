export type BasicIntent = 'YES' | 'NO' | 'UNKNOWN';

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
