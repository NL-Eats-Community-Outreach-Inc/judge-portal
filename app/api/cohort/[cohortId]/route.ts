import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { cohorts } from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import {
  canAccessCohort,
  isCohortName,
  isCohortStatus,
  isDate,
  isTime,
  isTimezone,
  isUuid,
  readJson,
  type CohortRouteContext,
} from '@/lib/classroom/cohorts';

export async function GET(_request: NextRequest, { params }: CohortRouteContext) {
  try {
    const user = await authServer.requireAnyRole(['admin', 'teacher', 'learner']);
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const allowed = await canAccessCohort(user, cohortId);
    if (!allowed) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id, cohortId)).limit(1);
    if (!cohort) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    return NextResponse.json({ cohort });
  } catch (error) {
    return handleRouteError(error, 'GET cohort');
  }
}

export async function PATCH(request: NextRequest, { params }: CohortRouteContext) {
  try {
    await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const body = await readJson(request);
    if (!body) return sendApiError(400, 'INVALID_JSON', 'A JSON object is required');
    const [existing] = await db.select().from(cohorts).where(eq(cohorts.id, cohortId)).limit(1);
    if (!existing) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    const updates: Partial<typeof cohorts.$inferInsert> = {};
    if ('name' in body) {
      if (!isCohortName(body.name))
        return sendApiError(
          422,
          'INVALID_NAME',
          'Name must follow the format Cohort 1, Cohort 2, etc.'
        );
      updates.name = body.name.trim();
    }
    if ('description' in body) {
      if (body.description !== null && typeof body.description !== 'string')
        return sendApiError(422, 'INVALID_DESCRIPTION', 'Description must be text or null');
      updates.description =
        typeof body.description === 'string' ? body.description.trim() || null : null;
    }
    if ('dayOfWeek' in body) {
      if (
        typeof body.dayOfWeek !== 'number' ||
        !Number.isInteger(body.dayOfWeek) ||
        body.dayOfWeek < 0 ||
        body.dayOfWeek > 6
      ) {
        return sendApiError(422, 'INVALID_DAY', 'dayOfWeek must be an integer between 0 and 6');
      }

      updates.dayOfWeek = body.dayOfWeek;
    }
    if ('startTime' in body) {
      if (!isTime(body.startTime))
        return sendApiError(422, 'INVALID_TIME', 'startTime must use HH:mm or HH:mm:ss');
      updates.startTime = body.startTime;
    }
    if ('timezone' in body) {
      if (!isTimezone(body.timezone))
        return sendApiError(422, 'INVALID_TIMEZONE', 'A valid IANA timezone is required');
      updates.timezone = body.timezone;
    }
    if ('startDate' in body) {
      if (!isDate(body.startDate))
        return sendApiError(422, 'INVALID_START_DATE', 'startDate must be YYYY-MM-DD');
      updates.startDate = body.startDate;
    }
    if ('endDate' in body) {
      if (!isDate(body.endDate))
        return sendApiError(422, 'INVALID_END_DATE', 'endDate must be YYYY-MM-DD');
      updates.endDate = body.endDate;
    }
    if ('status' in body) {
      if (!isCohortStatus(body.status))
        return sendApiError(422, 'INVALID_STATUS', 'Invalid cohort status');
      updates.status = body.status;
    }
    const nextStart = (updates.startDate as string | undefined) ?? existing.startDate;
    const nextEnd = (updates.endDate as string | undefined) ?? existing.endDate;
    if (nextEnd < nextStart)
      return sendApiError(422, 'INVALID_DATES', 'endDate cannot precede startDate');
    if (!Object.keys(updates).length)
      return sendApiError(400, 'NO_CHANGES', 'No supported cohort fields were supplied');
    const [cohort] = await db
      .update(cohorts)
      .set(updates)
      .where(eq(cohorts.id, cohortId))
      .returning();
    return NextResponse.json({ cohort });
  } catch (error) {
    return handleRouteError(error, 'PATCH cohort');
  }
}

export async function DELETE(_request: NextRequest, { params }: CohortRouteContext) {
  try {
    await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const [cohort] = await db
      .update(cohorts)
      .set({ status: 'archived' })
      .where(eq(cohorts.id, cohortId))
      .returning();
    if (!cohort) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    return NextResponse.json({
      cohort,
      message: 'Cohort archived; historical records were preserved.',
    });
  } catch (error) {
    return handleRouteError(error, 'DELETE cohort (archive)');
  }
}
