import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { cohortTeachers, cohorts, userProfiles } from '@/lib/db/schema';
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
    const user = await authServer.requireAnyRole(['admin', 'teacher']);
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    if (!(await canAccessCohort(user, cohortId)))
      return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    const teachers = await db
      .select({
        teacherId: cohortTeachers.teacherId,
        assignedBy: cohortTeachers.assignedBy,
        createdAt: cohortTeachers.createdAt,
        displayName: userProfiles.displayName,
        avatarPath: userProfiles.avatarPath,
      })
      .from(cohortTeachers)
      .leftJoin(userProfiles, eq(cohortTeachers.teacherId, userProfiles.userId))
      .where(eq(cohortTeachers.cohortId, cohortId));
    return NextResponse.json({ teachers });
  } catch (error) {
    return handleRouteError(error, 'GET cohort teachers');
  }
}

export async function POST(request: NextRequest, { params }: CohortRouteContext) {
  try {
    const admin = await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const body = await readJson(request);
    if (!body || !isUuid(body.teacherId))
      return sendApiError(400, 'INVALID_TEACHER_ID', 'A valid teacherId is required');
    const [cohort] = await db
      .select({ id: cohorts.id })
      .from(cohorts)
      .where(eq(cohorts.id, cohortId))
      .limit(1);
    if (!cohort) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');
    if (!(await hasRole(body.teacherId, 'teacher')))
      return sendApiError(
        422,
        'NOT_A_TEACHER',
        'The selected user does not have an assigned teacher role'
      );
    const [assignment] = await db
      .insert(cohortTeachers)
      .values({ cohortId, teacherId: body.teacherId, assignedBy: admin.id })
      .onConflictDoNothing()
      .returning();
    if (!assignment)
      return sendApiError(
        409,
        'ALREADY_ASSIGNED',
        'This teacher is already assigned to the cohort'
      );
    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST cohort teacher');
  }
}

export async function DELETE(request: NextRequest, { params }: CohortRouteContext) {
  try {
    await authServer.requireAdmin();
    const { cohortId } = await params;
    if (!isUuid(cohortId))
      return sendApiError(400, 'INVALID_COHORT_ID', 'A valid cohort ID is required');
    const teacherId = new URL(request.url).searchParams.get('teacherId');
    if (!isUuid(teacherId))
      return sendApiError(
        400,
        'INVALID_TEACHER_ID',
        'A valid teacherId query parameter is required'
      );
    const [removed] = await db
      .delete(cohortTeachers)
      .where(and(eq(cohortTeachers.cohortId, cohortId), eq(cohortTeachers.teacherId, teacherId)))
      .returning();
    if (!removed) return sendApiError(404, 'ASSIGNMENT_NOT_FOUND', 'Teacher assignment not found');
    return NextResponse.json({ removed: true, assignment: removed });
  } catch (error) {
    return handleRouteError(error, 'DELETE cohort teacher');
  }
}
