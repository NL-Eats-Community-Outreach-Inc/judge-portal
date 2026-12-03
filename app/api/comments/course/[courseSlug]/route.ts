import { NextResponse } from 'next/server';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/lib/db';
import { courseComments, courses, userProfiles, userRoles } from '@/lib/db/schema';

import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';

import { getCommentUser, getPagination, parseCommentBody } from '@/lib/classroom/comments';

type RouteContext = {
  params: Promise<{ courseSlug: string }>;
};

async function findCourse(courseSlug: string) {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.slug, courseSlug))
    .limit(1);

  return course ?? null;
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const { courseSlug } = await params;
    const course = await findCourse(courseSlug);

    if (!course) {
      return sendApiError(404, 'NOT_FOUND', 'Course not found');
    }

    const { page, pageSize, offset } = getPagination(request);

    const commentFilter = and(
      eq(courseComments.courseId, course.id),
      isNull(courseComments.deletedAt)
    );

    // Fetch the requested page and total count together.
    const [rows, countResult] = await Promise.all([
      db
        .select({
          id: courseComments.id,
          content: courseComments.content,
          createdAt: courseComments.createdAt,
          updatedAt: courseComments.updatedAt,
          userId: courseComments.userId,
          displayName: userProfiles.displayName,
          avatarPath: userProfiles.avatarPath,
        })
        .from(courseComments)
        .leftJoin(userProfiles, eq(courseComments.userId, userProfiles.userId))
        .where(commentFilter)
        .orderBy(desc(courseComments.createdAt), desc(courseComments.id))
        .limit(pageSize + 1)
        .offset(offset),

      db.select({ total: count() }).from(courseComments).where(commentFilter),
    ]);

    const total = countResult[0]?.total ?? 0;
    const hasMore = rows.length > pageSize;
    const comments = hasMore ? rows.slice(0, pageSize) : rows;

    // Retrieve role assignments for the authors on this page.
    const authorIds = [...new Set(comments.map((comment) => comment.userId))];

    const roleRows = authorIds.length
      ? await db
          .select({
            userId: userRoles.userId,
            role: userRoles.role,
          })
          .from(userRoles)
          .where(
            and(
              inArray(userRoles.userId, authorIds),
              inArray(userRoles.role, ['learner', 'teacher'])
            )
          )
      : [];

    const rolesByUserId = new Map<string, string[]>();

    for (const row of roleRows) {
      const existing = rolesByUserId.get(row.userId) ?? [];

      existing.push(row.role);
      rolesByUserId.set(row.userId, existing);
    }

    const enrichedComments = comments.map((comment) => ({
      id: comment.id,
      content: comment.content,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,

      author: {
        userId: comment.userId,
        displayName: comment.displayName ?? 'New user',
        avatarPath: comment.avatarPath,
        roles: rolesByUserId.get(comment.userId) ?? [],
      },
    }));

    return NextResponse.json({
      comments: enrichedComments,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        hasMore,
      },
    });
  } catch (error) {
    return handleRouteError(error, 'GET course comments');
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const { courseSlug } = await params;
    const course = await findCourse(courseSlug);

    if (!course) {
      return sendApiError(404, 'NOT_FOUND', 'Course not found');
    }

    const parsed = await parseCommentBody(request);
    if (parsed.response) return parsed.response;

    const now = new Date().toISOString();

    const [created] = await db
      .insert(courseComments)
      .values({
        courseId: course.id,
        userId: access.user!.id,
        content: parsed.content!,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST course comment');
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const { courseSlug } = await params;
    const course = await findCourse(courseSlug);

    if (!course) {
      return sendApiError(404, 'NOT_FOUND', 'Course not found');
    }

    const commentId = new URL(request.url).searchParams.get('commentId');

    if (!commentId) {
      return sendApiError(400, 'BAD_REQUEST', 'commentId is required');
    }

    const parsed = await parseCommentBody(request);
    if (parsed.response) return parsed.response;

    const [updated] = await db
      .update(courseComments)
      .set({
        content: parsed.content!,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(courseComments.id, commentId),
          eq(courseComments.courseId, course.id),
          eq(courseComments.userId, access.user!.id),
          isNull(courseComments.deletedAt)
        )
      )
      .returning();

    if (!updated) {
      return sendApiError(404, 'NOT_FOUND', 'Comment not found or you cannot edit it');
    }

    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error, 'PATCH course comment');
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const { courseSlug } = await params;
    const course = await findCourse(courseSlug);

    if (!course) {
      return sendApiError(404, 'NOT_FOUND', 'Course not found');
    }

    const commentId = new URL(request.url).searchParams.get('commentId');

    if (!commentId) {
      return sendApiError(400, 'BAD_REQUEST', 'commentId is required');
    }

    const where = access.isTeacher
      ? and(
          eq(courseComments.id, commentId),
          eq(courseComments.courseId, course.id),
          isNull(courseComments.deletedAt)
        )
      : and(
          eq(courseComments.id, commentId),
          eq(courseComments.courseId, course.id),
          eq(courseComments.userId, access.user.id),
          isNull(courseComments.deletedAt)
        );

    const [deleted] = await db
      .update(courseComments)
      .set({ deletedAt: new Date().toISOString() })
      .where(where)
      .returning({ id: courseComments.id });

    if (!deleted) {
      return sendApiError(404, 'NOT_FOUND', 'Comment not found or you cannot delete it');
    }

    return NextResponse.json({ success: true, id: deleted.id });
  } catch (error) {
    return handleRouteError(error, 'DELETE course comment');
  }
}
