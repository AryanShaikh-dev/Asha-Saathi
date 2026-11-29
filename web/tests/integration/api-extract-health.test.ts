// @vitest-environment node
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { POST as extractPost } from '@/app/api/extract/route';
import { createHealthGetHandler } from '@/lib/healthHandler';

describe('/api/extract and /api/health integration (IT-API-04, IT-API-15)', () => {
  it('IT-API-04: POST /api/extract with LLM disabled returns 200, schema-valid fields, and source rules', async () => {
    const req = new NextRequest('http://localhost:3000/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript:
          'Aaj Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Vaccination ke baare mein poochha. Agli visit Tuesday ko.',
        referenceDate: '2026-03-02T00:00:00.000Z',
      }),
    });

    const res = await extractPost(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.source).toBe('rules');
    expect(body.beneficiaryName).toBe('Savita');
    expect(body.visitType).toBe('vaccination_followup');
    expect(body.childAgeMonths).toBe(3);
    expect(body.nextVisitDate).toBe('2026-03-03');
  });

  it('IT-API-15: GET /api/health returns 200 when db and stt are ok, 503 when degraded', async () => {
    const okDb = {
      $queryRaw: async () => [{ '?column?': 1 }],
    } as unknown as PrismaClient;

    const okFetch: typeof fetch = async () => new Response('{"status":"ok"}', { status: 200 });

    const okHandler = createHealthGetHandler({
      db: okDb,
      sttUrl: 'http://stt:9000',
      llmEnabled: false,
      fetchFn: okFetch,
    });
    const okRes = await okHandler();
    const okBody = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okBody).toEqual({
      status: 'ok',
      web: 'ok',
      db: 'ok',
      stt: 'ok',
      llm: 'disabled',
    });

    const downFetch: typeof fetch = async () => {
      throw new Error('ECONNREFUSED');
    };
    const downHandler = createHealthGetHandler({
      db: okDb,
      sttUrl: 'http://stt:9000',
      llmEnabled: true,
      ollamaUrl: 'http://ollama:11434',
      fetchFn: downFetch,
    });
    const downRes = await downHandler();
    const downBody = await downRes.json();
    expect(downRes.status).toBe(503);
    expect(downBody).toEqual({
      status: 'degraded',
      web: 'ok',
      db: 'ok',
      stt: 'down',
      llm: 'down',
    });
  });
});
