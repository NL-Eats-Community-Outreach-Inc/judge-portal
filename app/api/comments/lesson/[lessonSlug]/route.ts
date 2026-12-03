import { NextResponse } from 'next/server';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';

import { db } from '@/lib/db';
import {
  courses,
  modules,
  lessons,
  lessonComments,
  userProfiles,
  userRoles,
} from '@/lib/db/schema';

import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';

import { getCommentUser, getPagination, parseCommentBody } from '@/lib/classroom/comments';

type RouteContext = {
  params: Promise<{
    lessonSlug: string;
  }>;
};

async function findLesson(
  lessonSlug: string,
  courseSlug: string | null,
  moduleSlug: string | null
) {
  if (!courseSlug || !moduleSlug) return null;

  const [result] = await db
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(modules, eq(lessons.moduleId, modules.id))
    .innerJoin(courses, eq(modules.courseId, courses.id))
    .where(
      and(eq(courses.slug, courseSlug), eq(modules.slug, moduleSlug), eq(lessons.slug, lessonSlug))
    )
    .limit(1);

  return result ?? null;
}

async function resolveLesson(request: Request, context: RouteContext) {
  const { lessonSlug } = await context.params;
  const searchParams = new URL(request.url).searchParams;

  return findLesson(lessonSlug, searchParams.get('courseSlug'), searchParams.get('moduleSlug'));
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const lesson = await resolveLesson(request, context);

    if (!lesson) {
      return sendApiError(404, 'NOT_FOUND', 'Lesson not found. Check courseSlug and moduleSlug.');
    }

    const { page, pageSize, offset } = getPagination(request);

    const commentFilter = and(
      eq(lessonComments.lessonId, lesson.id),
      isNull(lessonComments.deletedAt)
    );

    const [rows, countResult] = await Promise.all([
      db
        .select({
          id: lessonComments.id,
          content: lessonComments.content,
          createdAt: lessonComments.createdAt,
          updatedAt: lessonComments.updatedAt,
          userId: lessonComments.userId,
          displayName: userProfiles.displayName,
          avatarPath: userProfiles.avatarPath,
        })
        .from(lessonComments)
        .leftJoin(userProfiles, eq(lessonComments.userId, userProfiles.userId))
        .where(commentFilter)
        .orderBy(desc(lessonComments.createdAt), desc(lessonComments.id))
        .limit(pageSize + 1)
        .offset(offset),

      db.select({ total: count() }).from(lessonComments).where(commentFilter),
    ]);

    const total = countResult[0]?.total ?? 0;
    const hasMore = rows.length > pageSize;
    const comments = hasMore ? rows.slice(0, pageSize) : rows;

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
    return handleRouteError(error, 'GET lesson comments');
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const lesson = await resolveLesson(request, context);

    if (!lesson) {
      return sendApiError(404, 'NOT_FOUND', 'Lesson not found');
    }

    const parsed = await parseCommentBody(request);
    if (parsed.response) return parsed.response;

    const now = new Date().toISOString();

    const [created] = await db
      .insert(lessonComments)
      .values({
        lessonId: lesson.id,
        userId: access.user!.id,
        content: parsed.content!,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST lesson comment');
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const lesson = await resolveLesson(request, context);

    if (!lesson) {
      return sendApiError(404, 'NOT_FOUND', 'Lesson not found');
    }

    const commentId = new URL(request.url).searchParams.get('commentId');

    if (!commentId) {
      return sendApiError(400, 'BAD_REQUEST', 'commentId is required');
    }

    const parsed = await parseCommentBody(request);
    if (parsed.response) return parsed.response;

    const [updated] = await db
      .update(lessonComments)
      .set({
        content: parsed.content!,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(lessonComments.id, commentId),
          eq(lessonComments.lessonId, lesson.id),
          eq(lessonComments.userId, access.user!.id),
          isNull(lessonComments.deletedAt)
        )
      )
      .returning();

    if (!updated) {
      return sendApiError(404, 'NOT_FOUND', 'Comment not found or you cannot edit it');
    }

    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error, 'PATCH lesson comment');
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const access = await getCommentUser();
    if (access.response) return access.response;

    const lesson = await resolveLesson(request, context);

    if (!lesson) {
      return sendApiError(404, 'NOT_FOUND', 'Lesson not found');
    }

    const commentId = new URL(request.url).searchParams.get('commentId');

    if (!commentId) {
      return sendApiError(400, 'BAD_REQUEST', 'commentId is required');
    }

    const where = access.isTeacher
      ? and(
          eq(lessonComments.id, commentId),
          eq(lessonComments.lessonId, lesson.id),
          isNull(lessonComments.deletedAt)
        )
      : and(
          eq(lessonComments.id, commentId),
          eq(lessonComments.lessonId, lesson.id),
          eq(lessonComments.userId, access.user.id),
          isNull(lessonComments.deletedAt)
        );

    const [deleted] = await db
      .update(lessonComments)
      .set({ deletedAt: new Date().toISOString() })
      .where(where)
      .returning({ id: lessonComments.id });

    if (!deleted) {
      return sendApiError(404, 'NOT_FOUND', 'Comment not found or you cannot delete it');
    }

    return NextResponse.json({ success: true, id: deleted.id });
  } catch (error) {
    return handleRouteError(error, 'DELETE lesson comment');
  }
}
