import { z } from 'zod';

export const VisitTypeSchema = z.enum([
  'pregnancy_checkup',
  'newborn_visit',
  'vaccination_followup',
]);

export const DangerSignSchema = z.enum(['fever', 'breathing_difficulty', 'bleeding']);

export const RecordLanguageSchema = z.enum(['mr', 'hi', 'en', 'mixed']);

export const RecordSourceSchema = z.enum(['voice', 'tap', 'demo']);

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date')
  .refine((val) => {
    const d = new Date(`${val}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return false;
    return d.toISOString().slice(0, 10) === val;
  }, 'Invalid calendar date');

export const CreateVisitRecordSchema = z.object({
  clientId: z.string().uuid(),
  beneficiaryName: z.string().trim().min(1, 'beneficiaryName is required').max(120),
  visitType: VisitTypeSchema,
  childAgeMonths: z.number().int().min(0).max(60).nullable().optional(),
  topic: z.string().trim().max(200).nullable().optional(),
  vaccineDue: z.string().trim().max(80).nullable().optional(),
  nextVisitDate: IsoDateSchema,
  dangerSigns: z.array(DangerSignSchema).default([]),
  referralFlag: z.boolean().optional(),
  language: RecordLanguageSchema.default('mr'),
  source: RecordSourceSchema.default('voice'),
  confidence: z.record(z.string(), z.number().min(0).max(1)).default({}),
});

export type CreateVisitRecordInput = z.infer<typeof CreateVisitRecordSchema>;

export const ExtractRequestSchema = z.object({
  transcript: z.string().trim().min(1, 'transcript is required').max(5000),
  referenceDate: z.string().datetime().optional(),
});

export type ExtractRequestInput = z.infer<typeof ExtractRequestSchema>;
