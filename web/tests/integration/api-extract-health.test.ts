// @vitest-environment node
import { NextRequest } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { POST as extractPost } from '@/app/api/extract/route';
import { createExtractPostHandler } from '@/lib/extractHandler';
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
    expect(okBody).toMatchObject({
      status: 'ok',
      web: 'ok',
      db: 'ok',
      stt: 'ok',
      llm: 'disabled',
    });
    expect(typeof okBody.uptime).toBe('number');
    expect(typeof okBody.version).toBe('string');
    expect(typeof okBody.timestamp).toBe('string');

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
    expect(downBody).toMatchObject({
      status: 'degraded',
      web: 'ok',
      db: 'ok',
      stt: 'down',
      llm: 'down',
    });
  });

  it('IT-API-05: merges valid LLM JSON without overwriting rule value present in transcript', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          response: JSON.stringify({
            beneficiaryName: 'WrongName',
            visitType: 'vaccination_followup',
            childAgeMonths: 3,
            topic: 'vaccination',
            vaccineDue: 'Pentavalent',
            nextVisitDate: '2026-03-03',
            dangerSigns: [],
          }),
        }),
        { status: 200 }
      );

    const handler = createExtractPostHandler({
      llmEnabled: true,
      ollamaUrl: 'http://ollama:11434',
      fetchFn: mockFetch,
    });
    const req = new NextRequest('http://localhost:3000/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Aaj Savita tai ke ghar gayi. Agli visit Tuesday ko.',
        referenceDate: '2026-03-02T00:00:00.000Z',
      }),
    });

    const res = await handler(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe('llm');
    expect(body.beneficiaryName).toBe('Savita');
    expect(body.vaccineDue).toBe('Pentavalent');
    expect(body.warnings).toContain('llm_disagreement');
  });

  it('IT-API-06: falls back to rules with llm_invalid when LLM returns invalid JSON', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ response: 'not valid json' }), { status: 200 });

    const handler = createExtractPostHandler({
      llmEnabled: true,
      fetchFn: mockFetch,
    });
    const req = new NextRequest('http://localhost:3000/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Savita tai, Tuesday',
        referenceDate: '2026-03-02T00:00:00.000Z',
      }),
    });

    const res = await handler(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe('rules');
    expect(body.warnings).toContain('llm_invalid');
  });

  it('IT-API-07: falls back to rules with llm_timeout when LLM exceeds timeout', async () => {
    const slowFetch: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        });
      });

    const handler = createExtractPostHandler({
      llmEnabled: true,
      timeoutMs: 50,
      fetchFn: slowFetch,
    });
    const req = new NextRequest('http://localhost:3000/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Savita tai, Tuesday',
        referenceDate: '2026-03-02T00:00:00.000Z',
      }),
    });

    const res = await handler(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe('rules');
    expect(body.warnings).toContain('llm_timeout');
  });
});
