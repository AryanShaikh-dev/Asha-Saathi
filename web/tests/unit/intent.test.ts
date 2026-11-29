import { describe, expect, it } from 'vitest';
import { parseBasicIntent } from '@/lib/intent';

describe('intent (UT-INT-01 to UT-INT-06)', () => {
  it('UT-INT-01: recognizes YES phrases in mr, hi, and en', () => {
    for (const phrase of [
      'haan',
      'हाँ',
      'होय',
      'barobar',
      'बरोबर',
      'yes',
      'ji',
      'theek hai',
      'ठीक आहे',
    ]) {
      expect(parseBasicIntent(phrase)).toBe('YES');
    }
  });

  it('UT-INT-02: recognizes NO phrases in mr, hi, and en', () => {
    for (const phrase of ['nahi', 'नाही', 'nako', 'नको', 'galat', 'no']) {
      expect(parseBasicIntent(phrase)).toBe('NO');
    }
  });

  it('UT-INT-03: handles surrounding spaces and uppercase', () => {
    expect(parseBasicIntent('  HAAN ')).toBe('YES');
  });

  it('UT-INT-04: returns UNKNOWN for ambiguous or empty inputs', () => {
    for (const phrase of ['hmm', 'ok maybe', '']) {
      expect(parseBasicIntent(phrase)).toBe('UNKNOWN');
    }
  });

  it('UT-INT-05: returns UNKNOWN for contradiction haan nahi', () => {
    expect(parseBasicIntent('haan nahi')).toBe('UNKNOWN');
  });

  it('UT-INT-06: returns YES for repeated affirmative haan haan barobar', () => {
    expect(parseBasicIntent('haan haan barobar')).toBe('YES');
  });
});
