import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { createVisitRecord, deleteVisitRecord, listVisitRecords } from '@/lib/recordsRepo';
import { CreateVisitRecordSchema } from '@/lib/validation';

const UuidSchema = z.string().uuid();

export function createRecordsPostHandler(db: PrismaClient = prisma) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid JSON body', fieldErrors: {} },
        { status: 400 }
      );
    }

    const parsed = CreateVisitRecordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: 'Validation failed',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    try {
      const { record, duplicate } = await createVisitRecord(db, parsed.data);
      return NextResponse.json({ ...record, duplicate }, { status: duplicate ? 200 : 201 });
    } catch {
      return NextResponse.json(
        { error: 'DB_ERROR', messageKey: 'error.saveFailed', message: 'Database write failed' },
        { status: 500 }
      );
    }
  };
}

export function createRecordsGetHandler(db: PrismaClient = prisma) {
  return async function GET(req: NextRequest): Promise<NextResponse> {
    const url = new URL(req.url);
    const limitParam = url.searchParams.get('limit');
    const cursor = url.searchParams.get('cursor') ?? undefined;

    let limit = 20;
    if (limitParam !== null) {
      const parsed = Number.parseInt(limitParam, 10);
      if (Number.isNaN(parsed) || parsed < 1 || parsed > 100) {
        return NextResponse.json(
          { error: 'VALIDATION_ERROR', message: 'Invalid limit parameter' },
          { status: 400 }
        );
      }
      limit = parsed;
    }

    if (cursor !== undefined && !UuidSchema.safeParse(cursor).success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid cursor parameter' },
        { status: 400 }
      );
    }

    const result = await listVisitRecords(db, { limit, cursor });
    return NextResponse.json(result, { status: 200 });
  };
}

export function createRecordDeleteHandler(db: PrismaClient = prisma) {
  return async function DELETE(
    _req: NextRequest,
    context: { params: { id: string } }
  ): Promise<NextResponse> {
    const id = context.params.id;
    if (!UuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid record id' },
        { status: 400 }
      );
    }

    const deleted = await deleteVisitRecord(db, id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'NOT_FOUND', message: 'Record not found' },
        { status: 404 }
      );
    }
    return new NextResponse(null, { status: 204 });
  };
}
