import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/db';
import { formatPrompt, PromptKey } from '@/lib/prompts';
import { buildCountAnswer, parseQueryIntent, QueryRequestSchema } from '@/lib/query';

type Lang = 'mr' | 'hi' | 'en';

function visitLabel(visitType: string, lang: Lang): string {
  const key = `visitType_${visitType}` as PromptKey;
  const label = formatPrompt(key, lang);
  return label === key ? visitType : label;
}

function getDateRange(period: 'today' | 'yesterday' | 'this_week' | 'last_week', now: Date): {
  gte: Date;
  lt: Date;
} {
  const utcMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (period === 'today') {
    return { gte: utcMidnight, lt: new Date(utcMidnight.getTime() + 86400000) };
  }
  if (period === 'yesterday') {
    const start = new Date(utcMidnight.getTime() - 86400000);
    return { gte: start, lt: utcMidnight };
  }

  // Start of this week (Monday)
  const dayOfWeek = utcMidnight.getUTCDay(); // 0=Sun
  const daysFromMonday = (dayOfWeek + 6) % 7;
  const thisMonday = new Date(utcMidnight.getTime() - daysFromMonday * 86400000);
  const nextMonday = new Date(thisMonday.getTime() + 7 * 86400000);

  if (period === 'this_week') {
    return { gte: thisMonday, lt: nextMonday };
  }
  // last_week
  const lastMonday = new Date(thisMonday.getTime() - 7 * 86400000);
  return { gte: lastMonday, lt: thisMonday };
}

export function createQueryPostHandler(db: PrismaClient = prisma) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Invalid JSON' }, { status: 400 });
    }

    const parsed = QueryRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', fieldErrors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { transcript, language } = parsed.data;
    const intent = parseQueryIntent(transcript);
    const now = new Date();

    if (intent.type === 'UNKNOWN') {
      const unknownAnswers: Record<'mr' | 'hi' | 'en', string> = {
        mr: 'मला समजले नाही. कृपया वेगळ्या शब्दांत विचारा.',
        hi: 'मुझे समझ नहीं आया। कृपया अलग शब्दों में पूछें।',
        en: 'I did not understand. Please ask in different words.',
      };
      return NextResponse.json({ intent, answer: unknownAnswers[language] });
    }

    if (intent.type === 'COUNT_VISITS') {
      const range = getDateRange(intent.period, now);
      const rows = await db.visitRecord.findMany({
        where: { createdAt: range },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          beneficiaryName: true,
          visitType: true,
          vaccineDue: true,
          nextVisitDate: true,
        },
      });
      const count = rows.length;
      const base = buildCountAnswer(count, intent.period, language);
      if (count === 0) {
        return NextResponse.json({ intent, answer: base, count: 0, records: [] });
      }
      const details = rows
        .map((r) => {
          const vt = visitLabel(r.visitType, language);
          const dateStr = r.nextVisitDate.toISOString().slice(0, 10);
          return r.vaccineDue
            ? `${r.beneficiaryName} (${vt} - ${r.vaccineDue}, ${dateStr})`
            : `${r.beneficiaryName} (${vt}, ${dateStr})`;
        })
        .join(', ');
      const prefix: Record<Lang, string> = {
        mr: `${base} यामध्ये ${details} यांचा समावेश आहे.`,
        hi: `${base} इनमें ${details} शामिल हैं।`,
        en: `${base} Details: ${details}.`,
      };
      const records = rows.map((r) => ({
        name: r.beneficiaryName,
        date: r.nextVisitDate.toISOString().slice(0, 10),
        vaccine: r.vaccineDue ?? undefined,
      }));
      return NextResponse.json({ intent, answer: prefix[language], count, records });
    }

    if (intent.type === 'LIST_REFERRALS') {
      const rows = await db.visitRecord.findMany({
        where: { referralFlag: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { beneficiaryName: true, visitType: true, nextVisitDate: true },
      });
      const records = rows.map((r) => ({
        name: r.beneficiaryName,
        date: r.nextVisitDate.toISOString().slice(0, 10),
      }));
      const noReferrals: Record<Lang, string> = {
        mr: 'सध्या कोणत्याही लाभार्थ्याला रेफरल नाही.',
        hi: 'अभी किसी भी लाभार्थी को रेफरल नहीं है।',
        en: 'There are no referrals at this time.',
      };
      if (records.length === 0) {
        return NextResponse.json({ intent, answer: noReferrals[language], records });
      }
      const listText = rows
        .map(
          (r) =>
            `${r.beneficiaryName} (${visitLabel(r.visitType, language)}, ${r.nextVisitDate.toISOString().slice(0, 10)})`
        )
        .join(', ');
      const withReferrals: Record<Lang, string> = {
        mr: `सध्या ${records.length} रेफरल आहेत: ${listText}.`,
        hi: `अभी ${records.length} रेफरल हैं: ${listText}।`,
        en: `There are ${records.length} referral${records.length !== 1 ? 's' : ''}: ${listText}.`,
      };
      return NextResponse.json({ intent, answer: withReferrals[language], records });
    }

    if (intent.type === 'LIST_DUE_VACCINES') {
      const rows = await db.visitRecord.findMany({
        where: {
          OR: [{ vaccineDue: { not: null } }, { visitType: 'vaccination_followup' }],
        },
        orderBy: { nextVisitDate: 'asc' },
        take: 10,
        select: { beneficiaryName: true, vaccineDue: true, nextVisitDate: true },
      });
      const records = rows.map((r) => ({
        name: r.beneficiaryName,
        date: r.nextVisitDate.toISOString().slice(0, 10),
        vaccine: r.vaccineDue ?? undefined,
      }));
      const noVaccines: Record<Lang, string> = {
        mr: 'सध्या कोणाचेही लसीकरण बाकी नाही.',
        hi: 'अभी किसी का टीका बाकी नहीं है।',
        en: 'There are no due vaccines at this time.',
      };
      if (records.length === 0) {
        return NextResponse.json({ intent, answer: noVaccines[language], records });
      }
      const listText = records
        .map((r) => (r.vaccine ? `${r.name} (${r.vaccine}, ${r.date})` : `${r.name} (${r.date})`))
        .join(', ');
      const withVaccines: Record<Lang, string> = {
        mr: `एकूण ${records.length} लाभार्थ्यांचे लसीकरण बाकी आहे: ${listText}.`,
        hi: `कुल ${records.length} लाभार्थियों का टीकाकरण बाकी है: ${listText}।`,
        en: `${records.length} beneficiar${records.length !== 1 ? 'ies have' : 'y has'} due vaccines: ${listText}.`,
      };
      return NextResponse.json({ intent, answer: withVaccines[language], records });
    }

    if (intent.type === 'NEXT_VISIT') {
      const utcMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

      if (!intent.name) {
        const rows = await db.visitRecord.findMany({
          where: { nextVisitDate: { gte: utcMidnight } },
          orderBy: { nextVisitDate: 'asc' },
          take: 10,
          select: {
            beneficiaryName: true,
            visitType: true,
            vaccineDue: true,
            nextVisitDate: true,
          },
        });
        if (rows.length === 0) {
          const noneMsg: Record<Lang, string> = {
            mr: 'सध्या कोणतीही पुढची भेट नियोजित नाही.',
            hi: 'अभी कोई अगली विजिट निर्धारित नहीं है।',
            en: 'There are no upcoming visits scheduled.',
          };
          return NextResponse.json({ intent, answer: noneMsg[language], records: [] });
        }
        const records = rows.map((r) => ({
          name: r.beneficiaryName,
          date: r.nextVisitDate.toISOString().slice(0, 10),
          vaccine: r.vaccineDue ?? undefined,
        }));
        const listText = rows
          .map((r) => {
            const d = r.nextVisitDate.toISOString().slice(0, 10);
            const vt = visitLabel(r.visitType, language);
            return r.vaccineDue
              ? `${r.beneficiaryName} (${d} - ${vt}, ${r.vaccineDue})`
              : `${r.beneficiaryName} (${d} - ${vt})`;
          })
          .join(', ');
        const foundAll: Record<Lang, string> = {
          mr: `पुढील नियोजित भेटी (${rows.length}): ${listText}.`,
          hi: `आगामी विजिट (${rows.length}): ${listText}।`,
          en: `Upcoming scheduled visits (${rows.length}): ${listText}.`,
        };
        return NextResponse.json({ intent, answer: foundAll[language], records });
      }

      const row = await db.visitRecord.findFirst({
        where: {
          beneficiaryName: { contains: intent.name, mode: 'insensitive' },
          nextVisitDate: { gte: utcMidnight },
        },
        orderBy: { nextVisitDate: 'asc' },
        select: { beneficiaryName: true, visitType: true, vaccineDue: true, nextVisitDate: true },
      });
      if (!row) {
        const notFound: Record<Lang, string> = {
          mr: `${intent.name} साठी कोणतीही पुढची भेट सापडली नाही.`,
          hi: `${intent.name} के लिए कोई अगली विजिट नहीं मिली।`,
          en: `No upcoming visit found for ${intent.name}.`,
        };
        return NextResponse.json({ intent, answer: notFound[language] });
      }
      const dateStr = row.nextVisitDate.toISOString().slice(0, 10);
      const vt = visitLabel(row.visitType, language);
      const extra = row.vaccineDue ? ` (${vt}, ${row.vaccineDue})` : ` (${vt})`;
      const found: Record<Lang, string> = {
        mr: `${row.beneficiaryName} यांची पुढची भेट ${dateStr} रोजी आहे${extra}.`,
        hi: `${row.beneficiaryName} की अगली विजिट ${dateStr} को है${extra}।`,
        en: `The next visit for ${row.beneficiaryName} is on ${dateStr}${extra}.`,
      };
      return NextResponse.json({
        intent,
        answer: found[language],
        records: [{ name: row.beneficiaryName, date: dateStr, vaccine: row.vaccineDue ?? undefined }],
      });
    }

    return NextResponse.json({ error: 'INTERNAL', message: 'Unhandled intent' }, { status: 500 });
  };
}
