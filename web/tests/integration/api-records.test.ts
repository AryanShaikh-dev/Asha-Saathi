// @vitest-environment node
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { Prisma, PrismaClient } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createRecordDeleteHandler,
  createRecordsGetHandler,
  createRecordsPostHandler,
} from '@/lib/recordsHandler';

const TEST_DB_URL = process.env.DATABASE_URL ?? 'postgresql://asha:asha@localhost:5433/asha';

const testPrisma = new PrismaClient({
  datasources: { db: { url: TEST_DB_URL } },
});

const postHandler = createRecordsPostHandler(testPrisma);
const getHandler = createRecordsGetHandler(testPrisma);
const deleteHandler = createRecordDeleteHandler(testPrisma);

function makePayload(overrides: Record<string, unknown> = {}) {
  return {
    clientId: crypto.randomUUID(),
    beneficiaryName: 'Savita',
    visitType: 'vaccination_followup',
    childAgeMonths: 3,
    topic: 'vaccination',
    vaccineDue: 'Pentavalent',
    nextVisitDate: '2026-03-03',
    dangerSigns: [],
    referralFlag: false,
    language: 'mr',
    source: 'voice',
    confidence: { beneficiaryName: 0.9 },
    ...overrides,
  };
}

describe('records API and Postgres integration (IT-DB-01..02, IT-API-08..12)', () => {
  beforeEach(async () => {
    await testPrisma.visitRecord.deleteMany();
  });

  afterAll(async () => {
    await testPrisma.visitRecord.deleteMany();
    await testPrisma.$disconnect();
  });

  it('IT-DB-01: database schema matches Prisma visit_records table', async () => {
    const count = await testPrisma.visitRecord.count();
    expect(count).toBe(0);
  });

  it('IT-DB-02: rejects duplicate clientId at database unique constraint level', async () => {
    const clientId = crypto.randomUUID();
    await testPrisma.visitRecord.create({
      data: {
        clientId,
        beneficiaryName: 'Savita',
        visitType: 'vaccination_followup',
        nextVisitDate: new Date('2026-03-03T00:00:00Z'),
      },
    });

    await expect(
      testPrisma.visitRecord.create({
        data: {
          clientId,
          beneficiaryName: 'Meena',
          visitType: 'newborn_visit',
          nextVisitDate: new Date('2026-03-04T00:00:00Z'),
        },
      })
    ).rejects.toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  });

  it('IT-API-08: POST /api/records creates a row in Postgres and returns 201', async () => {
    const payload = makePayload();
    const req = new NextRequest('http://localhost:3000/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const res = await postHandler(req);
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.beneficiaryName).toBe('Savita');
    expect(body.nextVisitDate).toBe('2026-03-03');
    expect(body.duplicate).toBe(false);

    const row = await testPrisma.visitRecord.findUnique({ where: { id: body.id } });
    expect(row).not.toBeNull();
    expect(row?.clientId).toBe(payload.clientId);
  });

  it('IT-API-09: POST /api/records with invalid body returns 400 and inserts no row', async () => {
    const req = new NextRequest('http://localhost:3000/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beneficiaryName: '' }),
    });

    const res = await postHandler(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toBe('VALIDATION_ERROR');
    expect(body.fieldErrors).toBeDefined();
    expect(await testPrisma.visitRecord.count()).toBe(0);
  });

  it('IT-API-10: posting same clientId twice returns 201 then 200 duplicate with one row', async () => {
    const payload = makePayload();
    const req1 = new NextRequest('http://localhost:3000/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const req2 = new NextRequest('http://localhost:3000/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const res1 = await postHandler(req1);
    const res2 = await postHandler(req2);
    const body2 = await res2.json();

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(200);
    expect(body2.duplicate).toBe(true);
    expect(await testPrisma.visitRecord.count()).toBe(1);
  });

  it('IT-API-11: GET /api/records paginates 45 seeded rows newest-first at 20 per page', async () => {
    const baseTime = new Date('2026-03-01T00:00:00Z').getTime();
    await testPrisma.visitRecord.createMany({
      data: Array.from({ length: 45 }, (_, i) => ({
        clientId: crypto.randomUUID(),
        createdAt: new Date(baseTime + i * 1000),
        beneficiaryName: `Worker-${i}`,
        visitType: 'newborn_visit' as const,
        nextVisitDate: new Date('2026-03-05T00:00:00Z'),
      })),
    });

    const page1Res = await getHandler(
      new NextRequest('http://localhost:3000/api/records?limit=20')
    );
    const page1 = await page1Res.json();
    expect(page1Res.status).toBe(200);
    expect(page1.items).toHaveLength(20);
    expect(page1.items[0].beneficiaryName).toBe('Worker-44');
    expect(page1.nextCursor).toBeTruthy();

    const page2Res = await getHandler(
      new NextRequest(`http://localhost:3000/api/records?limit=20&cursor=${page1.nextCursor}`)
    );
    const page2 = await page2Res.json();
    expect(page2.items).toHaveLength(20);
    expect(page2.items[0].beneficiaryName).toBe('Worker-24');
    expect(page2.nextCursor).toBeTruthy();

    const page3Res = await getHandler(
      new NextRequest(`http://localhost:3000/api/records?limit=20&cursor=${page2.nextCursor}`)
    );
    const page3 = await page3Res.json();
    expect(page3.items).toHaveLength(5);
    expect(page3.nextCursor).toBeNull();
  });

  it('IT-API-12: DELETE /api/records/:id returns 204 for existing and 404 for missing', async () => {
    const created = await testPrisma.visitRecord.create({
      data: {
        clientId: crypto.randomUUID(),
        beneficiaryName: 'Meena',
        visitType: 'pregnancy_checkup',
        nextVisitDate: new Date('2026-03-06T00:00:00Z'),
      },
    });

    const delRes = await deleteHandler(
      new NextRequest(`http://localhost:3000/api/records/${created.id}`, { method: 'DELETE' }),
      { params: { id: created.id } }
    );
    expect(delRes.status).toBe(204);

    const missingRes = await deleteHandler(
      new NextRequest(`http://localhost:3000/api/records/${created.id}`, { method: 'DELETE' }),
      { params: { id: created.id } }
    );
    expect(missingRes.status).toBe(404);
  });
});
