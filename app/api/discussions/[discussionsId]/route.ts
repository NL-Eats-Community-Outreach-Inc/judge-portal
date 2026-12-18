import { NextResponse } from 'next/server';
import { and, eq, isNull, asc } from 'drizzle-orm';

import { db } from '@/lib/db';
import { discussions, userProfiles } from '@/lib/db/schema';

import {
  getDiscussionUser,
  requireCohortAccess,
  isDiscussionWindowOpen,
  isDiscussionAdmin,
  parseDiscussionBody,
} from '@/lib/classroom/discussions';

import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';

type Context = {
  params: Promise<{ discussionsId: string }>;
};

export async function GET(_request: Request, { params }: Context) {
  try {
    const access = await getDiscussionUser();
    if (access.response) return access.response;

    const { discussionsId: id } = await params;

    const [post] = await db
      .select({
        id: discussions.id,
        cohortId: discussions.cohortId,
        content: discussions.content,
        userId: discussions.userId,
        authorRole: discussions.authorRole,
        isPinned: discussions.isPinned,
        isAnnouncement: discussions.isAnnouncement,
        createdAt: discussions.createdAt,
        updatedAt: discussions.updatedAt,
        displayName: userProfiles.displayName,
        avatarPath: userProfiles.avatarPath,
      })
      .from(discussions)
      .leftJoin(userProfiles, eq(discussions.userId, userProfiles.userId))
      .where(
        and(eq(discussions.id, id), isNull(discussions.parentId), isNull(discussions.deletedAt))
      )
      .limit(1);

    if (!post) {
      return sendApiError(404, 'NOT_FOUND', 'Discussion not found');
    }

    if (!(await requireCohortAccess(access.user, post.cohortId))) {
      return sendApiError(403, 'FORBIDDEN', 'You cannot access this discussion');
    }

    const replies = await db
      .select({
        id: discussions.id,
        content: discussions.content,
        userId: discussions.userId,
        authorRole: discussions.authorRole,
        createdAt: discussions.createdAt,
        updatedAt: discussions.updatedAt,
        displayName: userProfiles.displayName,
        avatarPath: userProfiles.avatarPath,
      })
      .from(discussions)
      .leftJoin(userProfiles, eq(discussions.userId, userProfiles.userId))
      .where(and(eq(discussions.parentId, post.id), isNull(discussions.deletedAt)))
      .orderBy(asc(discussions.createdAt));

    return NextResponse.json({
      discussion: {
        ...post,
        author: {
          userId: post.userId,
          role: post.authorRole,
          displayName: post.displayName ?? 'New user',
          avatarPath: post.avatarPath,
        },
      },
      replies: replies.map((reply) => ({
        id: reply.id,
        content: reply.content,
        createdAt: reply.createdAt,
        updatedAt: reply.updatedAt,
        author: {
          userId: reply.userId,
          role: reply.authorRole,
          displayName: reply.displayName ?? 'New user',
          avatarPath: reply.avatarPath,
        },
      })),
    });
  } catch (error) {
    return handleRouteError(error, 'GET discussion');
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const access = await getDiscussionUser();
    if (access.response) return access.response;

    const { discussionsId: id } = await params;

    const [existing] = await db
      .select()
      .from(discussions)
      .where(and(eq(discussions.id, id), isNull(discussions.deletedAt)))
      .limit(1);

    if (!existing) {
      return sendApiError(404, 'NOT_FOUND', 'Discussion not found');
    }

    if (!(await requireCohortAccess(access.user, existing.cohortId))) {
      return sendApiError(403, 'FORBIDDEN', 'You cannot access this discussion');
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(400, 'BAD_REQUEST', 'Invalid request body');
    }

    const data = body as Record<string, unknown>;
    const admin = isDiscussionAdmin(access.user.role);
    const now = new Date().toISOString();

    // Admin deletion is soft deletion.
    if (data.action === 'delete') {
      if (!admin && access.user.role !== 'teacher') {
        return sendApiError(403, 'FORBIDDEN', 'Only teachers and admins can delete discussions');
      }

      const [deleted] = await db
        .update(discussions)
        .set({
          deletedAt: now,
          deletedBy: access.user.id,
          updatedAt: now,
        })
        .where(and(eq(discussions.id, id), isNull(discussions.deletedAt)))
        .returning({ id: discussions.id });

      return NextResponse.json({ success: true, id: deleted.id });
    }

    // Pinning and announcements are admin-only.
    if (data.action === 'pin' || data.action === 'announce') {
      if (!admin && access.user.role !== 'teacher') {
        return sendApiError(
          403,
          'FORBIDDEN',
          'Only teachers and admins can manage discussion posts'
        );
      }

      if (existing.parentId) {
        return sendApiError(400, 'BAD_REQUEST', 'Replies cannot be pinned or announced');
      }

      const value = data.value;

      if (typeof value !== 'boolean') {
        return sendApiError(400, 'BAD_REQUEST', 'value must be boolean');
      }

      const [updated] = await db
        .update(discussions)
        .set({
          ...(data.action === 'pin' ? { isPinned: value } : { isAnnouncement: value }),
          updatedAt: now,
        })
        .where(eq(discussions.id, id))
        .returning();

      return NextResponse.json(updated);
    }

    // Editing is limited to the original author.
    if (existing.userId !== access.user.id) {
      return sendApiError(403, 'FORBIDDEN', 'You can only edit your own messages');
    }

    if (!(await isDiscussionWindowOpen(existing.cohortId))) {
      return sendApiError(403, 'DISCUSSIONS_CLOSED', 'This cohort discussion board is closed');
    }

    const parsed = await parseDiscussionBody(
      new Request(request.url, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      })
    );

    if (parsed.response) return parsed.response;

    const [updated] = await db
      .update(discussions)
      .set({
        content: parsed.content!,
        updatedAt: now,
      })
      .where(
        and(
          eq(discussions.id, id),
          eq(discussions.userId, access.user.id),
          isNull(discussions.deletedAt)
        )
      )
      .returning();

    if (!updated) {
      return sendApiError(404, 'NOT_FOUND', 'Discussion not found');
    }

    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error, 'PATCH discussion');
  }
}
