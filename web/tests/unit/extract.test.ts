import { describe, expect, it } from 'vitest';
import { ExtractedDraft, extractFields, mergeDraft } from '@/lib/extract';

const REF_DATE = new Date('2026-03-02T00:00:00Z');

describe('extractFields (UT-EXT-01 to UT-EXT-13)', () => {
  it('UT-EXT-01: extracts full sample visit summary', () => {
    const res = extractFields(
      'Aaj Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Vaccination ke baare mein poochha. Agli visit Tuesday ko.',
      { referenceDate: REF_DATE }
    );
    expect(res.beneficiaryName).toBe('Savita');
    expect(res.visitType).toBe('vaccination_followup');
    expect(res.childAgeMonths).toBe(3);
    expect(res.topic).toContain('vaccination');
    expect(res.nextVisitDate).toBe('2026-03-03');
    expect(res.vaccineDue).toBeNull();
    expect(res.dangerSigns).toEqual([]);
  });

  it('UT-EXT-02: extracts names across Latin and Devanagari honorifics', () => {
    expect(extractFields('Savita tai ke ghar', { referenceDate: REF_DATE }).beneficiaryName).toBe(
      'Savita'
    );
    expect(extractFields('सविताबाईंच्या घरी', { referenceDate: REF_DATE }).beneficiaryName).toBe(
      'सविता'
    );
    expect(extractFields('Meena ben', { referenceDate: REF_DATE }).beneficiaryName).toBe('Meena');
  });

  it('UT-EXT-03: detects pregnancy_checkup visit type', () => {
    for (const phrase of ['garbhavati', 'गरोदर', 'pregnant', 'ANC checkup']) {
      expect(extractFields(phrase, { referenceDate: REF_DATE }).visitType).toBe(
        'pregnancy_checkup'
      );
    }
  });

  it('UT-EXT-04: detects newborn_visit visit type', () => {
    for (const phrase of ['navjat', 'नवजात', 'newborn baby']) {
      expect(extractFields(phrase, { referenceDate: REF_DATE }).visitType).toBe('newborn_visit');
    }
  });

  it('UT-EXT-05: normalizes vaccines penta, बीसीजी, OPV, measles, MR', () => {
    expect(extractFields('penta', { referenceDate: REF_DATE }).vaccineDue).toBe('Pentavalent');
    expect(extractFields('बीसीजी', { referenceDate: REF_DATE }).vaccineDue).toBe('BCG');
    expect(extractFields('OPV', { referenceDate: REF_DATE }).vaccineDue).toBe('OPV');
    expect(extractFields('measles', { referenceDate: REF_DATE }).vaccineDue).toBe('MR');
    expect(extractFields('MR', { referenceDate: REF_DATE }).vaccineDue).toBe('MR');
  });

  it('UT-EXT-06: detects unnegated danger signs and sets referralFlag true', () => {
    const r1 = extractFields('ताप आहे', { referenceDate: REF_DATE });
    expect(r1.dangerSigns).toContain('fever');
    expect(r1.referralFlag).toBe(true);

    const r2 = extractFields('bukhar hai', { referenceDate: REF_DATE });
    expect(r2.dangerSigns).toContain('fever');
    expect(r2.referralFlag).toBe(true);

    const r3 = extractFields('saans lene mein taklif', { referenceDate: REF_DATE });
    expect(r3.dangerSigns).toContain('breathing_difficulty');
    expect(r3.referralFlag).toBe(true);

    const r4 = extractFields('रक्तस्राव', { referenceDate: REF_DATE });
    expect(r4.dangerSigns).toContain('bleeding');
    expect(r4.referralFlag).toBe(true);

    const r5 = extractFields('bleeding ho rahi hai', { referenceDate: REF_DATE });
    expect(r5.dangerSigns).toContain('bleeding');
    expect(r5.referralFlag).toBe(true);
  });

  it('UT-EXT-07: ignores negated danger signs and keeps referralFlag false', () => {
    for (const phrase of ['ताप नाही', 'bukhar nahi hai', 'no fever']) {
      const res = extractFields(phrase, { referenceDate: REF_DATE });
      expect(res.dangerSigns).toEqual([]);
      expect(res.referralFlag).toBe(false);
    }
  });

  it('UT-EXT-08: returns all null fields and no_fields_found warning for hello hello', () => {
    const res = extractFields('hello hello', { referenceDate: REF_DATE });
    expect(res.beneficiaryName).toBeNull();
    expect(res.visitType).toBeNull();
    expect(res.childAgeMonths).toBeNull();
    expect(res.nextVisitDate).toBeNull();
    expect(res.warnings).toContain('no_fields_found');
  });

  it('UT-EXT-09: provides confidence between 0 and 1 for extracted fields and none for absent fields', () => {
    const res = extractFields('Savita tai, penta', { referenceDate: REF_DATE });
    expect(res.confidence.beneficiaryName).toBeGreaterThan(0);
    expect(res.confidence.beneficiaryName).toBeLessThanOrEqual(1);
    expect(res.confidence.vaccineDue).toBeGreaterThan(0);
    expect(res.confidence.vaccineDue).toBeLessThanOrEqual(1);
    expect(res.confidence.nextVisitDate).toBeUndefined();
    expect(res.confidence.childAgeMonths).toBeUndefined();
  });

  it('UT-EXT-10: mergeDraft never overwrites non-null existing values with null', () => {
    const existing: ExtractedDraft = extractFields('Savita tai, Tuesday', {
      referenceDate: REF_DATE,
    });
    const incoming: ExtractedDraft = extractFields('penta', { referenceDate: REF_DATE });
    const merged = mergeDraft(existing, incoming);

    expect(merged.beneficiaryName).toBe('Savita');
    expect(merged.nextVisitDate).toBe('2026-03-03');
    expect(merged.vaccineDue).toBe('Pentavalent');
  });

  it('UT-EXT-11: rejects out-of-range age (200 months) with warning age_out_of_range', () => {
    const res = extractFields('bachcha 200 mahine', { referenceDate: REF_DATE });
    expect(res.childAgeMonths).toBeNull();
    expect(res.warnings).toContain('age_out_of_range');
  });

  it('UT-EXT-12: extracts name and topic from mixed-script utterance', () => {
    const res = extractFields('आज Savita tai के घर गई, vaccination discuss kiya', {
      referenceDate: REF_DATE,
    });
    expect(res.beneficiaryName).toBe('Savita');
    expect(res.topic).toBe('vaccination');
  });

  it('UT-EXT-13: is deterministic for the same input and reference date', () => {
    const input = 'Savita tai ke ghar gayi, teen mahine ka bachcha, Tuesday';
    const first = extractFields(input, { referenceDate: REF_DATE });
    const second = extractFields(input, { referenceDate: REF_DATE });
    expect(first).toEqual(second);
  });

  it('extracts fields from Whisper Marathi phonetic output (Pushpa tai vaccine 4 months next month)', () => {
    const res = extractFields('पूष्पताई वेक्सिन चार मैंनेच़ बार पूड़चा मैंनेच तपास्नी', {
      referenceDate: REF_DATE,
    });
    expect(res.beneficiaryName).toBe('पूष्प');
    expect(res.visitType).toBe('vaccination_followup');
    expect(res.childAgeMonths).toBe(4);
    expect(res.nextVisitDate).toBe('2026-04-02');
  });

  it('does not trigger danger sign false positives on tapasni or madam', () => {
    const res = extractFields('Madam, garodar tapasni keli', { referenceDate: REF_DATE });
    expect(res.dangerSigns).toEqual([]);
    expect(res.referralFlag).toBe(false);

    const real = extractFields('Tap aahe ani dam lagto', { referenceDate: REF_DATE });
    expect(real.dangerSigns).toContain('fever');
    expect(real.dangerSigns).toContain('breathing_difficulty');
    expect(real.referralFlag).toBe(true);
  });

  it('ignores clinical stop words as beneficiary names and supports visited <Name>', () => {
    const res1 = extractFields('Aaj garodar tapasni keli', { referenceDate: REF_DATE });
    expect(res1.beneficiaryName).toBeNull();

    const res2 = extractFields('Visited Sunita for checkup', { referenceDate: REF_DATE });
    expect(res2.beneficiaryName).toBe('Sunita');
  });

  it('does not treat standalone "today/आज" as nextVisitDate without a next-visit clause', () => {
    const res = extractFields('आज सविता ताईंच्या घरी भेट दिली', { referenceDate: REF_DATE });
    expect(res.nextVisitDate).toBeNull();
  });

  it('prioritizes vaccination_followup when explicit vaccine/lasikaran appears with newborn', () => {
    const res = extractFields('नवजात बाळाचे लसीकरण — पेंटा लस', { referenceDate: REF_DATE });
    expect(res.visitType).toBe('vaccination_followup');
    expect(res.vaccineDue).toBe('Pentavalent');
  });

  it('extracts age, vaccine, and weekday from Whisper Marathi phonetic drift (पंता, सुक्रवारी)', () => {
    const res = extractFields(
      'आद्या तीन जगरी भेट लिए, बाल चार महिने आहे. पंता लस देजी आ हे, फुड़षी बेछ सुक्रवारी.',
      { referenceDate: REF_DATE }
    );
    expect(res.visitType).toBe('vaccination_followup');
    expect(res.childAgeMonths).toBe(4);
    expect(res.vaccineDue).toBe('Pentavalent');
    expect(res.nextVisitDate).toBe('2026-03-06');
  });
});
