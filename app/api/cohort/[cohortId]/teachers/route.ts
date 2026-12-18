import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { cohortTeachers, cohorts, userProfiles, userRoles } from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import {
  canAccessCohort,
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
    const requestedIds: unknown = body?.teacherIds ?? (body?.teacherId ? [body.teacherId] : null);
    if (!Array.isArray(requestedIds) || requestedIds.length === 0 || !requestedIds.every(isUuid))
      return sendApiError(
        400,
        'INVALID_TEACHER_IDS',
        'A non-empty array of valid teacher IDs is required'
      );
    const teacherIds = [...new Set(requestedIds as string[])];
    if (teacherIds.length !== requestedIds.length)
      return sendApiError(
        422,
        'DUPLICATE_TEACHER_IDS',
        'The teacher selection contains duplicate users'
      );

    const [cohort] = await db
      .select({ id: cohorts.id })
      .from(cohorts)
      .where(eq(cohorts.id, cohortId))
      .limit(1);
    if (!cohort) return sendApiError(404, 'COHORT_NOT_FOUND', 'Cohort not found');

    const validTeachers = await db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .where(and(inArray(userRoles.userId, teacherIds), eq(userRoles.role, 'teacher')));
    const validTeacherIds = new Set(validTeachers.map((row) => row.userId));
    const invalidIds = teacherIds.filter((id) => !validTeacherIds.has(id));
    if (invalidIds.length > 0)
      return sendApiError(
        422,
        'NOT_A_TEACHER',
        'One or more selected accounts do not have an assigned teacher role',
        { invalidTeacherIds: invalidIds }
      );

    const assignments = await db.transaction(async (tx) =>
      tx
        .insert(cohortTeachers)
        .values(teacherIds.map((teacherId) => ({ cohortId, teacherId, assignedBy: admin.id })))
        .onConflictDoNothing()
        .returning()
    );
    return NextResponse.json({ assignments, assignedCount: assignments.length }, { status: 201 });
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
