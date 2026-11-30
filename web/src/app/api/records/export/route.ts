import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { buildCsv } from '@/lib/csv';
import { listVisitRecords } from '@/lib/recordsRepo';

export async function GET(): Promise<NextResponse> {
  try {
    // Fetch up to 1000 records for export
    const { items } = await listVisitRecords(prisma, { limit: 1000 });
    const csv = buildCsv(items);

    const timestamp = new Date().toISOString().slice(0, 10);
    const filename = `asha-saathi-visits-${timestamp}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'EXPORT_FAILED', message: 'Could not export records' }, { status: 500 });
  }
}
