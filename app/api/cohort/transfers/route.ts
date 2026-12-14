import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  cohortMemberships,
  cohortTeachers,
  cohortTransferRequests,
  cohorts,
  userProfiles,
} from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import { isUuid, readJson } from '@/lib/classroom/cohorts';

export async function GET() {
  try {
    const user = await authServer.requireAnyRole(['admin', 'teacher', 'learner']);
    const base = db
      .select({
        id: cohortTransferRequests.id,
        userId: cohortTransferRequests.userId,
        fromCohortId: cohortTransferRequests.fromCohortId,
        toCohortId: cohortTransferRequests.toCohortId,
        status: cohortTransferRequests.status,
        reason: cohortTransferRequests.reason,
        adminNote: cohortTransferRequests.adminNote,
        reviewedBy: cohortTransferRequests.reviewedBy,
        requestedAt: cohortTransferRequests.requestedAt,
        reviewedAt: cohortTransferRequests.reviewedAt,
        displayName: userProfiles.displayName,
      })
      .from(cohortTransferRequests)
      .leftJoin(userProfiles, eq(cohortTransferRequests.userId, userProfiles.userId));
    const rows =
      user.role === 'admin'
        ? await base.orderBy(desc(cohortTransferRequests.requestedAt))
        : user.role === 'teacher'
          ? await base
              .innerJoin(
                cohortTeachers,
                and(
                  eq(cohortTeachers.cohortId, cohortTransferRequests.fromCohortId),
                  eq(cohortTeachers.teacherId, user.id)
                )
              )
              .orderBy(desc(cohortTransferRequests.requestedAt))
          : await base
              .where(eq(cohortTransferRequests.userId, user.id))
              .orderBy(desc(cohortTransferRequests.requestedAt));
    return NextResponse.json({ requests: rows });
  } catch (error) {
    return handleRouteError(error, 'GET cohort transfer requests');
  }
}

/** Learners may request a transfer; only an admin can approve/reject it. */
export async function POST(request: NextRequest) {
  try {
    const learner = await authServer.requireLearner();
    const body = await readJson(request);
    if (!body || !isUuid(body.toCohortId))
      return sendApiError(400, 'INVALID_TARGET_COHORT', 'A valid toCohortId is required');
    if (body.reason !== undefined && body.reason !== null && typeof body.reason !== 'string')
      return sendApiError(422, 'INVALID_REASON', 'reason must be text or null');
    if (typeof body.reason === 'string' && body.reason.length > 2000)
      return sendApiError(422, 'INVALID_REASON', 'reason must be 2000 characters or fewer');
    const [current] = await db
      .select()
      .from(cohortMemberships)
      .where(and(eq(cohortMemberships.userId, learner.id), eq(cohortMemberships.status, 'active')))
      .limit(1);
    if (!current)
      return sendApiError(
        409,
        'NO_CURRENT_COHORT',
        'You must belong to a current cohort before requesting a transfer'
      );
    if (current.cohortId === body.toCohortId)
      return sendApiError(422, 'SAME_COHORT', 'You are already assigned to that cohort');
    const [target] = await db
      .select()
      .from(cohorts)
      .where(eq(cohorts.id, body.toCohortId))
      .limit(1);
    if (!target || target.status === 'completed' || target.status === 'archived')
      return sendApiError(
        404,
        'TARGET_COHORT_UNAVAILABLE',
        'The requested cohort is not available'
      );
    const [created] = await db
      .insert(cohortTransferRequests)
      .values({
        userId: learner.id,
        fromCohortId: current.cohortId,
        toCohortId: body.toCohortId,
        reason: typeof body.reason === 'string' ? body.reason.trim() || null : null,
        status: 'pending',
      })
      .returning();
    return NextResponse.json({ request: created }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST cohort transfer request');
  }
}
