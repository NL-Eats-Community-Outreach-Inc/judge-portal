import { NextResponse } from 'next/server';
import { and, asc, count, desc, eq, ilike, inArray, isNull } from 'drizzle-orm';

import { db } from '@/lib/db';
import { discussions, userProfiles } from '@/lib/db/schema';

import {
  getDiscussionUser,
  requireCohortAccess,
  isDiscussionWindowOpen,
  parseDiscussionBody,
} from '@/lib/classroom/discussions';

import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';

export async function GET(request: Request) {
  try {
    const access = await getDiscussionUser();
    if (access.response) return access.response;

    const params = new URL(request.url).searchParams;

    const cohortId = params.get('cohortId');
    if (!cohortId) {
      return sendApiError(400, 'BAD_REQUEST', 'cohortId is required');
    }

    if (!(await requireCohortAccess(access.user, cohortId))) {
      return sendApiError(403, 'FORBIDDEN', 'You cannot access this cohort');
    }

    const page = Math.max(1, Number(params.get('page')) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.get('pageSize')) || 20));
    const search = params.get('search')?.trim();

    const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest';
    const pinnedParam = params.get('pinned');

    const conditions = [
      eq(discussions.cohortId, cohortId),
      isNull(discussions.parentId),
      isNull(discussions.deletedAt),
    ];

    if (pinnedParam === 'true') conditions.push(eq(discussions.isPinned, true));
    if (pinnedParam === 'false') conditions.push(eq(discussions.isPinned, false));

    if (search) {
      conditions.push(ilike(discussions.content, `%${search}%`));
    }

    const filter = and(...conditions);

    const [rows, totalResult, pinnedCountResult] = await Promise.all([
      db
        .select({
          id: discussions.id,
          cohortId: discussions.cohortId,
          content: discussions.content,
          isPinned: discussions.isPinned,
          isAnnouncement: discussions.isAnnouncement,
          createdAt: discussions.createdAt,
          updatedAt: discussions.updatedAt,
          userId: discussions.userId,
          authorRole: discussions.authorRole,
          displayName: userProfiles.displayName,
          avatarPath: userProfiles.avatarPath,
        })
        .from(discussions)
        .leftJoin(userProfiles, eq(discussions.userId, userProfiles.userId))
        .where(filter)
        .orderBy(
          desc(discussions.isPinned),
          ...(sort === 'oldest'
            ? [asc(discussions.createdAt), asc(discussions.id)]
            : [desc(discussions.createdAt), desc(discussions.id)])
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),

      db.select({ total: count() }).from(discussions).where(filter),
      db
        .select({ total: count() })
        .from(discussions)
        .where(
          and(
            eq(discussions.cohortId, cohortId),
            isNull(discussions.parentId),
            isNull(discussions.deletedAt),
            eq(discussions.isPinned, true)
          )
        ),
    ]);

    const ids = rows.map((row) => row.id);

    const replyCounts = ids.length
      ? await db
          .select({
            parentId: discussions.parentId,
            total: count(),
          })
          .from(discussions)
          .where(and(inArray(discussions.parentId, ids), isNull(discussions.deletedAt)))
          .groupBy(discussions.parentId)
      : [];

    const counts = new Map(replyCounts.map((row) => [row.parentId, row.total]));

    return NextResponse.json({
      discussions: rows.map((row) => ({
        id: row.id,
        cohortId: row.cohortId,
        content: row.content,
        isPinned: row.isPinned,
        isAnnouncement: row.isAnnouncement,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        author: {
          userId: row.userId,
          role: row.authorRole,
          displayName: row.displayName ?? 'New user',
          avatarPath: row.avatarPath,
        },
        replyCount: counts.get(row.id) ?? 0,
      })),
      pinnedCount: pinnedCountResult[0]?.total ?? 0,
      pagination: {
        page,
        pageSize,
        total: totalResult[0]?.total ?? 0,
        totalPages: Math.ceil((totalResult[0]?.total ?? 0) / pageSize),
      },
    });
  } catch (error) {
    return handleRouteError(error, 'GET discussions');
  }
}

export async function POST(request: Request) {
  try {
    const access = await getDiscussionUser();
    if (access.response) return access.response;

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(400, 'BAD_REQUEST', 'Invalid request body');
    }

    const cohortId = (body as Record<string, unknown>).cohortId;

    if (typeof cohortId !== 'string') {
      return sendApiError(400, 'BAD_REQUEST', 'cohortId is required');
    }

    if (!(await requireCohortAccess(access.user, cohortId))) {
      return sendApiError(403, 'FORBIDDEN', 'You cannot access this cohort');
    }

    if (!(await isDiscussionWindowOpen(cohortId))) {
      return sendApiError(403, 'DISCUSSIONS_CLOSED', 'This cohort discussion board is closed');
    }

    const parsed = await parseDiscussionBody(
      new Request(request.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    );

    if (parsed.response) return parsed.response;

    const now = new Date().toISOString();

    const [created] = await db
      .insert(discussions)
      .values({
        cohortId,
        userId: access.user.id,
        authorRole: access.user.role,
        content: parsed.content!,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST discussion');
  }
}
