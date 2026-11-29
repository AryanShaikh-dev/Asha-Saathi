import { Prisma, PrismaClient, VisitRecord } from '@prisma/client';
import { CreateVisitRecordInput } from '@/lib/validation';

export interface VisitRecordDto {
  id: string;
  clientId: string;
  createdAt: string;
  beneficiaryName: string;
  visitType: 'pregnancy_checkup' | 'newborn_visit' | 'vaccination_followup';
  childAgeMonths: number | null;
  topic: string | null;
  vaccineDue: string | null;
  nextVisitDate: string;
  dangerSigns: string[];
  referralFlag: boolean;
  language: 'mr' | 'hi' | 'en' | 'mixed';
  source: 'voice' | 'tap' | 'demo';
  confidence: Record<string, number>;
}

function toDto(row: VisitRecord): VisitRecordDto {
  const confObj: Record<string, number> = {};
  if (row.confidence && typeof row.confidence === 'object' && !Array.isArray(row.confidence)) {
    for (const [k, v] of Object.entries(row.confidence)) {
      if (typeof v === 'number') {
        confObj[k] = v;
      }
    }
  }

  return {
    id: row.id,
    clientId: row.clientId,
    createdAt: row.createdAt.toISOString(),
    beneficiaryName: row.beneficiaryName,
    visitType: row.visitType,
    childAgeMonths: row.childAgeMonths,
    topic: row.topic,
    vaccineDue: row.vaccineDue,
    nextVisitDate: row.nextVisitDate.toISOString().slice(0, 10),
    dangerSigns: row.dangerSigns,
    referralFlag: row.referralFlag,
    language: row.language,
    source: row.source,
    confidence: confObj,
  };
}

export async function createVisitRecord(
  db: PrismaClient,
  input: CreateVisitRecordInput
): Promise<{ record: VisitRecordDto; duplicate: boolean }> {
  const referralFlag = input.referralFlag ?? input.dangerSigns.length > 0;
  const nextVisitDate = new Date(`${input.nextVisitDate}T00:00:00Z`);

  try {
    const created = await db.visitRecord.create({
      data: {
        clientId: input.clientId,
        beneficiaryName: input.beneficiaryName,
        visitType: input.visitType,
        childAgeMonths: input.childAgeMonths ?? null,
        topic: input.topic ?? null,
        vaccineDue: input.vaccineDue ?? null,
        nextVisitDate,
        dangerSigns: input.dangerSigns,
        referralFlag,
        language: input.language,
        source: input.source,
        confidence: input.confidence,
      },
    });
    return { record: toDto(created), duplicate: false };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const existing = await db.visitRecord.findUnique({
        where: { clientId: input.clientId },
      });
      if (existing) {
        return { record: toDto(existing), duplicate: true };
      }
    }
    throw err;
  }
}

export interface ListVisitRecordsResult {
  items: VisitRecordDto[];
  nextCursor: string | null;
}

export async function listVisitRecords(
  db: PrismaClient,
  options: { limit?: number; cursor?: string } = {}
): Promise<ListVisitRecordsResult> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
  const rows = await db.visitRecord.findMany({
    take: limit + 1,
    ...(options.cursor
      ? {
          cursor: { id: options.cursor },
          skip: 1,
        }
      : {}),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const lastItem = slice[slice.length - 1];

  return {
    items: slice.map(toDto),
    nextCursor: hasMore && lastItem ? lastItem.id : null,
  };
}

export async function deleteVisitRecord(db: PrismaClient, id: string): Promise<boolean> {
  try {
    await db.visitRecord.delete({ where: { id } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return false;
    }
    throw err;
  }
}
