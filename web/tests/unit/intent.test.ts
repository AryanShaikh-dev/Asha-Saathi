import { describe, expect, it } from 'vitest';
import { parseBasicIntent, parseIntent } from '@/lib/intent';

const REF_DATE = new Date('2026-03-02T00:00:00Z');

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

  it('UT-INT-07: parses Tuesday nahi Wednesday as CORRECTION nextVisitDate', () => {
    const res = parseIntent('Tuesday nahi Wednesday', { referenceDate: REF_DATE });
    expect(res).toEqual({
      type: 'CORRECTION',
      field: 'nextVisitDate',
      value: 'Wednesday',
      normalizedValue: '2026-03-04',
    });
  });

  it('UT-INT-08: parses naam Sunita hai and नाव सुनिता आहे as CORRECTION beneficiaryName', () => {
    expect(parseIntent('naam Sunita hai', { referenceDate: REF_DATE })).toEqual({
      type: 'CORRECTION',
      field: 'beneficiaryName',
      value: 'Sunita',
    });
    expect(parseIntent('नाव सुनिता आहे', { referenceDate: REF_DATE })).toEqual({
      type: 'CORRECTION',
      field: 'beneficiaryName',
      value: 'सुनिता',
    });
  });

  it('UT-INT-09: parses penta nahi BCG as CORRECTION vaccineDue BCG', () => {
    expect(parseIntent('penta nahi BCG', { referenceDate: REF_DATE })).toEqual({
      type: 'CORRECTION',
      field: 'vaccineDue',
      value: 'BCG',
      normalizedValue: 'BCG',
    });
  });

  it('UT-INT-10: parses tarikh badlo as CORRECTION_REQUEST nextVisitDate', () => {
    expect(parseIntent('tarikh badlo')).toEqual({
      type: 'CORRECTION_REQUEST',
      field: 'nextVisitDate',
    });
  });

  it('UT-INT-11: parses repeat phrases as REPEAT', () => {
    for (const phrase of ['phir se bolo', 'पुन्हा सांगा', 'repeat']) {
      expect(parseIntent(phrase)).toEqual({ type: 'REPEAT' });
    }
  });

  it('UT-INT-12: parses cancel phrases as CANCEL', () => {
    for (const phrase of ['raho dijiye', 'राहू दे', 'cancel']) {
      expect(parseIntent(phrase)).toEqual({ type: 'CANCEL' });
    }
  });

  it('UT-INT-13: prioritizes CORRECTION_REQUEST over haan in haan lekin tarikh badlo', () => {
    expect(parseIntent('haan lekin tarikh badlo')).toEqual({
      type: 'CORRECTION_REQUEST',
      field: 'nextVisitDate',
    });
  });

  it('UT-INT-14: returns UNKNOWN for dots only or Whisper filler Thank you.', () => {
    expect(parseIntent('...')).toEqual({ type: 'UNKNOWN' });
    expect(parseIntent('Thank you.')).toEqual({ type: 'UNKNOWN' });
  });
});
