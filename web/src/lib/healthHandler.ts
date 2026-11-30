import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/db';

export type ServiceStatus = 'ok' | 'down' | 'disabled';

export interface HealthHandlerOptions {
  db?: PrismaClient;
  sttUrl?: string;
  llmEnabled?: boolean;
  ollamaUrl?: string;
  fetchFn?: typeof fetch;
}

async function checkHttpHealth(url: string, fetchFn: typeof fetch): Promise<'ok' | 'down'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetchFn(url, { signal: controller.signal });
    return res.ok ? 'ok' : 'down';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

export function createHealthGetHandler(options: HealthHandlerOptions = {}) {
  return async function GET(): Promise<NextResponse> {
    const db = options.db ?? prisma;
    const sttUrl = (options.sttUrl ?? process.env.STT_URL ?? 'http://stt:9000').replace(/\/+$/, '');
    const llmEnabled = options.llmEnabled ?? process.env.LLM_ENABLED === 'true';
    const ollamaUrl = (
      options.ollamaUrl ??
      process.env.OLLAMA_URL ??
      'http://ollama:11434'
    ).replace(/\/+$/, '');
    const fetchFn = options.fetchFn ?? fetch;

    let dbStatus: 'ok' | 'down' = 'down';
    try {
      await db.$queryRaw`SELECT 1`;
      dbStatus = 'ok';
    } catch {
      dbStatus = 'down';
    }

    const sttStatus = await checkHttpHealth(`${sttUrl}/health`, fetchFn);
    const llmStatus: ServiceStatus = llmEnabled
      ? await checkHttpHealth(`${ollamaUrl}/api/tags`, fetchFn)
      : 'disabled';

    const healthy = dbStatus === 'ok' && sttStatus === 'ok';
    return NextResponse.json(
      {
        status: healthy ? 'ok' : 'degraded',
        web: 'ok',
        db: dbStatus,
        stt: sttStatus,
        llm: llmStatus,
        uptime: Math.floor(process.uptime()),
        version: process.env.npm_package_version ?? '0.1.0',
        timestamp: new Date().toISOString(),
      },
      { status: healthy ? 200 : 503 }
    );
  };
}
