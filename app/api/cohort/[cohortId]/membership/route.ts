import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { cohortMemberships, cohorts, userProfiles } from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import {
  canAccessCohort,
  hasRole,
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
    if (!(await canAccessCohort(user, cohortId)))
      return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    const [cohort] = await db
      .select({ id: cohorts.id })
      .from(cohorts)
      .where(eq(cohorts.id, cohortId))
      .limit(1);
    if (!cohort) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    if (user.role === 'learner') {
      const [membership] = await db
        .select()
        .from(cohortMemberships)
        .where(
          and(
            eq(cohortMemberships.cohortId, cohortId),
            eq(cohortMemberships.userId, user.id),
            eq(cohortMemberships.status, 'active')
          )
        )
        .limit(1);
      return NextResponse.json({ memberships: membership ? [membership] : [] });
    }
    const memberships = await db
      .select({
        id: cohortMemberships.id,
        cohortId: cohortMemberships.cohortId,
        userId: cohortMemberships.userId,
        status: cohortMemberships.status,
        assignmentSource: cohortMemberships.assignmentSource,
        assignedBy: cohortMemberships.assignedBy,
        joinedAt: cohortMemberships.joinedAt,
        endedAt: cohortMemberships.endedAt,
        createdAt: cohortMemberships.createdAt,
        updatedAt: cohortMemberships.updatedAt,
        displayName: userProfiles.displayName,
        avatarPath: userProfiles.avatarPath,
      })
      .from(cohortMemberships)
      .leftJoin(userProfiles, eq(cohortMemberships.userId, userProfiles.userId))
      .where(eq(cohortMemberships.cohortId, cohortId));
    return NextResponse.json({ memberships });
  } catch (error) {
    return handleRouteError(error, 'GET cohort memberships');
  }
}

/** Admin assigns a learner. A partial unique index guarantees one active cohort per learner. */
export async function POST(request: NextRequest, { params }: CohortRouteContext) {
  try {
    const admin = await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const body = await readJson(request);
    if (!body || !isUuid(body.userId))
      return sendApiError(400, 'INVALID_USER_ID', 'A valid learner userId is required');
    if (!(await hasRole(body.userId, 'learner')))
      return sendApiError(
        422,
        'NOT_A_LEARNER',
        'The selected user does not have an assigned learner role'
      );
    const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id, cohortId)).limit(1);
    if (!cohort) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    if (cohort.status === 'archived' || cohort.status === 'completed')
      return sendApiError(
        409,
        'COHORT_CLOSED',
        'Learners cannot be assigned to a completed or archived cohort'
      );
    const [existing] = await db
      .select()
      .from(cohortMemberships)
      .where(and(eq(cohortMemberships.userId, body.userId), eq(cohortMemberships.status, 'active')))
      .limit(1);
    if (existing)
      return sendApiError(
        409,
        'ACTIVE_MEMBERSHIP_EXISTS',
        'This learner already belongs to a current cohort. Move them instead.'
      );
    const [membership] = await db
      .insert(cohortMemberships)
      .values({
        cohortId,
        userId: body.userId,
        status: 'active',
        assignmentSource: 'admin',
        assignedBy: admin.id,
      })
      .returning();
    return NextResponse.json({ membership }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST cohort membership');
  }
}

/** Admin can move, complete, or withdraw a learner. Previous membership rows are retained. */
export async function PATCH(request: NextRequest, { params }: CohortRouteContext) {
  try {
    const admin = await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const body = await readJson(request);
    if (!body || !isUuid(body.userId))
      return sendApiError(400, 'INVALID_USER_ID', 'A valid userId is required');
    const action = body.action;
    if (action !== 'move' && action !== 'complete' && action !== 'withdraw')
      return sendApiError(422, 'INVALID_ACTION', 'action must be move, complete, or withdraw');
    const [current] = await db
      .select()
      .from(cohortMemberships)
      .where(
        and(
          eq(cohortMemberships.cohortId, cohortId),
          eq(cohortMemberships.userId, body.userId),
          eq(cohortMemberships.status, 'active')
        )
      )
      .limit(1);
    if (!current)
      return sendApiError(
        404,
        'ACTIVE_MEMBERSHIP_NOT_FOUND',
        'No active membership exists for this learner in this cohort'
      );
    const now = new Date().toISOString();
    if (action === 'move') {
      if (!isUuid(body.toCohortId) || body.toCohortId === cohortId)
        return sendApiError(
          422,
          'INVALID_TARGET_COHORT',
          'A different valid toCohortId is required'
        );
      const [target] = await db
        .select()
        .from(cohorts)
        .where(eq(cohorts.id, body.toCohortId))
        .limit(1);
      if (!target || target.status === 'archived' || target.status === 'completed')
        return sendApiError(
          409,
          'TARGET_COHORT_UNAVAILABLE',
          'Target cohort does not accept learners'
        );
      const result = await db.transaction(async (tx) => {
        await tx
          .update(cohortMemberships)
          .set({ status: 'transferred', endedAt: now, updatedAt: now })
          .where(eq(cohortMemberships.id, current.id));
        const [created] = await tx
          .insert(cohortMemberships)
          .values({
            cohortId: body.toCohortId as string,
            userId: body.userId as string,
            status: 'active',
            assignmentSource: 'transfer',
            assignedBy: admin.id,
            joinedAt: now,
          })
          .returning();
        return created;
      });
      return NextResponse.json({
        membership: result,
        message: 'Learner moved; previous membership retained.',
      });
    }
    const status = action === 'complete' ? 'completed' : 'withdrawn';
    const [updated] = await db
      .update(cohortMemberships)
      .set({ status, endedAt: now, updatedAt: now })
      .where(eq(cohortMemberships.id, current.id))
      .returning();
    return NextResponse.json({ membership: updated });
  } catch (error) {
    return handleRouteError(error, 'PATCH cohort membership');
  }
}

/** DELETE is a soft withdrawal, never a destructive delete. */
export async function DELETE(request: NextRequest, { params }: CohortRouteContext) {
  try {
    await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const userId = new URL(request.url).searchParams.get('userId');
    if (!isUuid(userId))
      return sendApiError(400, 'INVALID_USER_ID', 'A valid userId query parameter is required');
    const [updated] = await db
      .update(cohortMemberships)
      .set({
        status: 'withdrawn',
        endedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(cohortMemberships.cohortId, cohortId),
          eq(cohortMemberships.userId, userId),
          eq(cohortMemberships.status, 'active')
        )
      )
      .returning();
    if (!updated)
      return sendApiError(404, 'ACTIVE_MEMBERSHIP_NOT_FOUND', 'Active membership not found');
    return NextResponse.json({
      membership: updated,
      message: 'Membership withdrawn; history preserved.',
    });
  } catch (error) {
    return handleRouteError(error, 'DELETE cohort membership (withdraw)');
  }
}
