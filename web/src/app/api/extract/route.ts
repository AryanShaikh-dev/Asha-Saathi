import { NextRequest, NextResponse } from 'next/server';
import { extractFields } from '@/lib/extract';
import { ExtractRequestSchema } from '@/lib/validation';

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', message: 'Invalid JSON body' },
      { status: 400 }
    );
  }

  const parsed = ExtractRequestSchema.safeParse(body);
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

  const referenceDate = parsed.data.referenceDate
    ? new Date(parsed.data.referenceDate)
    : new Date();
  const extracted = extractFields(parsed.data.transcript, { referenceDate });

  return NextResponse.json({ ...extracted, source: 'rules' }, { status: 200 });
}
