import { describe, expect, it } from 'vitest';
import {
  checkBeneficiaryName,
  fuzzyMatch,
  similarity,
  VACCINE_FUZZY_CANDIDATES,
  VISIT_TYPE_FUZZY_CANDIDATES,
  WEEKDAY_FUZZY_CANDIDATES,
} from '@/lib/fuzzy';

describe('fuzzy matching (UT-FUZZ-01 to UT-FUZZ-08)', () => {
  it('UT-FUZZ-01: matches pentawalent, pentavelent, penta, पेंटा to Pentavalent', () => {
    for (const input of ['pentawalent', 'pentavelent', 'penta', 'पेंटा']) {
      const res = fuzzyMatch(input, VACCINE_FUZZY_CANDIDATES);
      expect(res?.value).toBe('Pentavalent');
      expect(res?.needsConfirm).toBe(false);
    }
  });

  it('UT-FUZZ-02: rejects xyz and banana with null', () => {
    expect(fuzzyMatch('xyz', VACCINE_FUZZY_CANDIDATES)).toBeNull();
    expect(fuzzyMatch('banana', VACCINE_FUZZY_CANDIDATES)).toBeNull();
  });

  it('UT-FUZZ-03: returns needsConfirm true for a string scoring ~0.7 against Pentavalent', () => {
    // 'pentavxxent' (len 11, 2 substitutions -> 9/11 = 0.818) or 'pentaxxxent' (8/11 = 0.727)
    const res = fuzzyMatch('pentaxxxent', VACCINE_FUZZY_CANDIDATES);
    expect(res).not.toBeNull();
    expect(res?.value).toBe('Pentavalent');
    expect(res?.score).toBeGreaterThanOrEqual(0.6);
    expect(res?.score).toBeLessThan(0.85);
    expect(res?.needsConfirm).toBe(true);
  });

  it('UT-FUZZ-04: matches vaccination followup, laseekaran, लसीकरण', () => {
    for (const input of ['vaccination followup', 'laseekaran', 'लसीकरण']) {
      const res = fuzzyMatch(input, VISIT_TYPE_FUZZY_CANDIDATES);
      expect(res?.value).toBe('vaccination_followup');
    }
  });

  it('UT-FUZZ-05: matches mangalwar, mangalvar, मंगलवार, tuesdy to Tuesday', () => {
    for (const input of ['mangalwar', 'mangalvar', 'मंगलवार', 'tuesdy']) {
      const res = fuzzyMatch(input, WEEKDAY_FUZZY_CANDIDATES);
      expect(res?.value).toBe('Tuesday');
    }
  });

  it('UT-FUZZ-06: flags Savitha when Savita is saved with needsConfirm true and suggestion Savita', () => {
    const res = checkBeneficiaryName('Savitha', 0.92, ['Savita', 'Meena']);
    expect(res.needsConfirm).toBe(true);
    expect(res.suggestion).toBe('Savita');
  });

  it('UT-FUZZ-07: accepts exact saved name Savita with STT confidence 0.9 without confirmation', () => {
    const res = checkBeneficiaryName('Savita', 0.9, ['Savita', 'Meena']);
    expect(res.accepted).toBe('Savita');
    expect(res.needsConfirm).toBe(false);
    expect(res.suggestion).toBeNull();
  });

  it('UT-FUZZ-08: similarity between सविता and savita is >= 0.85 and symmetric', () => {
    const ab = similarity('सविता', 'savita');
    const ba = similarity('savita', 'सविता');
    expect(ab).toBeGreaterThanOrEqual(0.85);
    expect(ab).toBe(ba);
  });
});
