import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { cohortMemberships, cohortTeachers, cohorts } from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import {
  isCohortName,
  isCohortStatus,
  isDate,
  isTime,
  isTimezone,
  readJson,
} from '@/lib/classroom/cohorts';

export async function GET() {
  try {
    const user = await authServer.requireAnyRole(['admin', 'teacher', 'learner']);
    if (user.role === 'admin') {
      const rows = await db
        .select()
        .from(cohorts)
        .orderBy(asc(cohorts.startDate), asc(cohorts.name));
      return NextResponse.json({ cohorts: rows });
    }
    if (user.role === 'teacher') {
      const rows = await db
        .select({ cohort: cohorts })
        .from(cohortTeachers)
        .innerJoin(cohorts, eq(cohortTeachers.cohortId, cohorts.id))
        .where(eq(cohortTeachers.teacherId, user.id))
        .orderBy(asc(cohorts.startDate), asc(cohorts.name));
      return NextResponse.json({ cohorts: rows.map((r) => r.cohort) });
    }
    const rows = await db
      .select({ cohort: cohorts })
      .from(cohortMemberships)
      .innerJoin(cohorts, eq(cohortMemberships.cohortId, cohorts.id))
      .where(and(eq(cohortMemberships.userId, user.id), eq(cohortMemberships.status, 'active')))
      .orderBy(asc(cohorts.startDate), asc(cohorts.name));
    return NextResponse.json({ cohorts: rows.map((r) => r.cohort) });
  } catch (error) {
    return handleRouteError(error, 'GET cohorts');
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await authServer.requireAdmin();
    const body = await readJson(request);
    if (!body) return sendApiError(400, 'INVALID_JSON', 'A JSON object is required');
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const { dayOfWeek, startTime, startDate, endDate } = body;
    const timezone = body.timezone === undefined ? 'America/St_Johns' : body.timezone;
    const status = body.status === undefined ? 'draft' : body.status;
    if (!isCohortName(name))
      return sendApiError(
        422,
        'INVALID_NAME',
        'Name must follow the format Cohort 1, Cohort 2, etc.'
      );
    if (body.description != null && typeof body.description !== 'string')
      return sendApiError(422, 'INVALID_DESCRIPTION', 'Description must be text or null');
    if (!Number.isInteger(dayOfWeek) || (dayOfWeek as number) < 0 || (dayOfWeek as number) > 6)
      return sendApiError(
        422,
        'INVALID_DAY',
        'dayOfWeek must be an integer from 0 (Sunday) to 6 (Saturday)'
      );
    if (!isTime(startTime))
      return sendApiError(422, 'INVALID_TIME', 'startTime must use HH:mm or HH:mm:ss');
    if (!isTimezone(timezone))
      return sendApiError(422, 'INVALID_TIMEZONE', 'A valid IANA timezone is required');
    if (!isDate(startDate) || !isDate(endDate) || endDate < startDate)
      return sendApiError(
        422,
        'INVALID_DATES',
        'Valid startDate and endDate are required; endDate cannot precede startDate'
      );
    if (status !== 'draft' && status !== 'active')
      return sendApiError(422, 'INVALID_STATUS', 'New cohorts must be draft or active');
    const [cohort] = await db
      .insert(cohorts)
      .values({
        name,
        description: typeof body.description === 'string' ? body.description.trim() || null : null,
        dayOfWeek: dayOfWeek as number,
        startTime,
        timezone,
        startDate,
        endDate,
        status: isCohortStatus(status) ? status : 'draft',
        createdBy: user.id,
      })
      .returning();
    return NextResponse.json({ cohort }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST cohort');
  }
}
