import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  cohortMemberships,
  cohortTeachers,
  cohortTransferRequests,
  cohorts,
} from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import { isUuid, readJson, type CohortRouteContext } from '@/lib/classroom/cohorts';

/**
 * PATCH /api/cohort/[cohortId]/transfer
 * Admin approves or rejects a pending request originating in this cohort.
 * Approval closes the old membership, creates the new active membership, and
 * marks the request approved in one transaction. Membership history is kept.
 * Body: { requestId, action: 'approve' | 'reject', adminNote? }
 */
export async function PATCH(request: NextRequest, { params }: CohortRouteContext) {
  try {
    const reviewer = await authServer.requireAnyRole(['admin', 'teacher']);
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    if (reviewer.role === 'teacher') {
      const [assignment] = await db
        .select({ id: cohortTeachers.id })
        .from(cohortTeachers)
        .where(
          and(eq(cohortTeachers.cohortId, cohortId), eq(cohortTeachers.teacherId, reviewer.id))
        )
        .limit(1);
      if (!assignment) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    }
    const body = await readJson(request);
    if (!body || !isUuid(body.requestId))
      return sendApiError(400, 'INVALID_REQUEST_ID', 'A valid requestId is required');
    if (body.action !== 'approve' && body.action !== 'reject')
      return sendApiError(422, 'INVALID_ACTION', 'action must be approve or reject');
    if (
      body.adminNote !== undefined &&
      body.adminNote !== null &&
      typeof body.adminNote !== 'string'
    )
      return sendApiError(422, 'INVALID_ADMIN_NOTE', 'adminNote must be text or null');
    if (typeof body.adminNote === 'string' && body.adminNote.length > 2000)
      return sendApiError(422, 'INVALID_ADMIN_NOTE', 'adminNote must be 2000 characters or fewer');

    const outcome = await db.transaction(async (tx) => {
      const [transfer] = await tx
        .select()
        .from(cohortTransferRequests)
        .where(
          and(
            eq(cohortTransferRequests.id, body.requestId as string),
            eq(cohortTransferRequests.fromCohortId, cohortId),
            eq(cohortTransferRequests.status, 'pending')
          )
        )
        .limit(1);
      if (!transfer) return { error: 'NOT_FOUND' as const };

      const now = new Date().toISOString();
      if (body.action === 'reject') {
        const [updated] = await tx
          .update(cohortTransferRequests)
          .set({
            status: 'rejected',
            reviewedBy: reviewer.id,
            reviewedAt: now,
            adminNote: typeof body.adminNote === 'string' ? body.adminNote.trim() || null : null,
          })
          .where(
            and(
              eq(cohortTransferRequests.id, transfer.id),
              eq(cohortTransferRequests.status, 'pending')
            )
          )
          .returning();
        return updated ? { request: updated } : { error: 'CONFLICT' as const };
      }

      const [target] = await tx
        .select()
        .from(cohorts)
        .where(eq(cohorts.id, transfer.toCohortId))
        .limit(1);
      if (!target || target.status === 'completed' || target.status === 'archived')
        return { error: 'TARGET_UNAVAILABLE' as const };
      const [current] = await tx
        .select()
        .from(cohortMemberships)
        .where(
          and(
            eq(cohortMemberships.userId, transfer.userId),
            eq(cohortMemberships.cohortId, transfer.fromCohortId),
            eq(cohortMemberships.status, 'active')
          )
        )
        .limit(1);
      if (!current) return { error: 'MEMBERSHIP_CHANGED' as const };

      const [closed] = await tx
        .update(cohortMemberships)
        .set({
          status: 'transferred',
          endedAt: now,
          updatedAt: now,
        })
        .where(and(eq(cohortMemberships.id, current.id), eq(cohortMemberships.status, 'active')))
        .returning();
      if (!closed) return { error: 'MEMBERSHIP_CHANGED' as const };

      const [membership] = await tx
        .insert(cohortMemberships)
        .values({
          cohortId: transfer.toCohortId,
          userId: transfer.userId,
          status: 'active',
          assignmentSource: 'transfer',
          assignedBy: reviewer.id,
          joinedAt: now,
        })
        .returning();
      const [updatedRequest] = await tx
        .update(cohortTransferRequests)
        .set({
          status: 'approved',
          reviewedBy: reviewer.id,
          reviewedAt: now,
          adminNote: typeof body.adminNote === 'string' ? body.adminNote.trim() || null : null,
        })
        .where(
          and(
            eq(cohortTransferRequests.id, transfer.id),
            eq(cohortTransferRequests.status, 'pending')
          )
        )
        .returning();
      if (!updatedRequest) return { error: 'CONFLICT' as const };
      return { request: updatedRequest, membership };
    });

    if ('error' in outcome) {
      if (outcome.error === 'NOT_FOUND')
        return sendApiError(
          404,
          'PENDING_TRANSFER_NOT_FOUND',
          'Pending transfer request not found for this cohort'
        );
      if (outcome.error === 'TARGET_UNAVAILABLE')
        return sendApiError(
          409,
          'TARGET_COHORT_UNAVAILABLE',
          'Target cohort is completed or archived'
        );
      if (outcome.error === 'MEMBERSHIP_CHANGED')
        return sendApiError(
          409,
          'MEMBERSHIP_CHANGED',
          'The learner no longer has an active membership in the source cohort'
        );
      return sendApiError(409, 'TRANSFER_CONFLICT', 'The transfer request was already processed');
    }
    return NextResponse.json({
      ...outcome,
      message:
        body.action === 'approve'
          ? 'Transfer approved and membership moved.'
          : 'Transfer request rejected.',
    });
  } catch (error) {
    return handleRouteError(error, 'PATCH cohort transfer');
  }
}
