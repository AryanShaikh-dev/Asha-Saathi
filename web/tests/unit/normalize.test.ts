import { describe, expect, it } from 'vitest';
import {
  devanagariToAsciiDigits,
  extractAgeInMonths,
  normalizeNextVisitDate,
  normalizeText,
  normalizeVaccine,
} from '@/lib/normalize';

// Fixed reference date per TEST_PLAN.md: Monday 2 March 2026
const REF_DATE = new Date('2026-03-02T00:00:00Z');

describe('normalize (UT-NORM-01 to UT-NORM-12)', () => {
  it('UT-NORM-01: converts Devanagari digits ३ and १२ to ASCII 3 and 12', () => {
    expect(devanagariToAsciiDigits('३')).toBe('3');
    expect(devanagariToAsciiDigits('१२')).toBe('12');
  });

  it('UT-NORM-02: extracts childAgeMonths 3 from teen mahine ka bachcha', () => {
    expect(extractAgeInMonths('teen mahine ka bachcha')).toEqual({
      ageMonths: 3,
      outOfRange: false,
    });
  });

  it('UT-NORM-03: extracts childAgeMonths 3 from तीन महिने', () => {
    expect(extractAgeInMonths('तीन महिने')).toEqual({
      ageMonths: 3,
      outOfRange: false,
    });
  });

  it('UT-NORM-04: extracts childAgeMonths 3 from 3 months old', () => {
    expect(extractAgeInMonths('3 months old')).toEqual({
      ageMonths: 3,
      outOfRange: false,
    });
  });

  it('UT-NORM-05: extracts childAgeMonths 12 from ek saal ka', () => {
    expect(extractAgeInMonths('ek saal ka')).toEqual({
      ageMonths: 12,
      outOfRange: false,
    });
  });

  it('UT-NORM-06: resolves kal and udya in next-visit context to 2026-03-03', () => {
    expect(normalizeNextVisitDate('Agli visit kal ko', REF_DATE)).toBe('2026-03-03');
    expect(normalizeNextVisitDate('udya bhet', REF_DATE)).toBe('2026-03-03');
  });

  it('UT-NORM-07: resolves parso in next-visit context to 2026-03-04', () => {
    expect(normalizeNextVisitDate('parso aana', REF_DATE)).toBe('2026-03-04');
  });

  it('UT-NORM-08: resolves Tuesday to 2026-03-03', () => {
    expect(normalizeNextVisitDate('Tuesday', REF_DATE)).toBe('2026-03-03');
  });

  it('UT-NORM-09: resolves Monday (same weekday as today) to 2026-03-09', () => {
    expect(normalizeNextVisitDate('Monday', REF_DATE)).toBe('2026-03-09');
  });

  it('UT-NORM-10: resolves मंगळवार and मंगलवार to 2026-03-03', () => {
    expect(normalizeNextVisitDate('मंगळवार', REF_DATE)).toBe('2026-03-03');
    expect(normalizeNextVisitDate('मंगलवार', REF_DATE)).toBe('2026-03-03');
  });

  it('UT-NORM-11: resolves 15 tarikh to 2026-03-15 and 1 tarikh to 2026-04-01', () => {
    expect(normalizeNextVisitDate('15 tarikh', REF_DATE)).toBe('2026-03-15');
    expect(normalizeNextVisitDate('1 tarikh', REF_DATE)).toBe('2026-04-01');
  });

  it('UT-NORM-12: returns empty result with no exception for empty, whitespace, or symbols', () => {
    for (const input of ['', '   ', '!!! ??? ...']) {
      expect(normalizeText(input)).toBe('');
      expect(extractAgeInMonths(input)).toEqual({ ageMonths: null, outOfRange: false });
      expect(normalizeNextVisitDate(input, REF_DATE)).toBeNull();
      expect(normalizeVaccine(input)).toBeNull();
    }
  });
});
