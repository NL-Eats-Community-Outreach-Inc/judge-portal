import { NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';

import { db } from '@/lib/db';
import { discussions } from '@/lib/db/schema';

import {
  getDiscussionUser,
  requireCohortAccess,
  isDiscussionWindowOpen,
  parseDiscussionBody,
} from '@/lib/classroom/discussions';

import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';

type Context = {
  params: Promise<{ discussionsId: string }>;
};

export async function POST(request: Request, { params }: Context) {
  try {
    const access = await getDiscussionUser();
    if (access.response) return access.response;

    const { discussionsId: id } = await params;

    const [parent] = await db
      .select()
      .from(discussions)
      .where(
        and(eq(discussions.id, id), isNull(discussions.parentId), isNull(discussions.deletedAt))
      )
      .limit(1);

    if (!parent) {
      return sendApiError(404, 'NOT_FOUND', 'Discussion not found');
    }

    if (!(await requireCohortAccess(access.user, parent.cohortId))) {
      return sendApiError(403, 'FORBIDDEN', 'You cannot access this discussion');
    }

    if (!(await isDiscussionWindowOpen(parent.cohortId))) {
      return sendApiError(403, 'DISCUSSIONS_CLOSED', 'This cohort discussion board is closed');
    }

    const parsed = await parseDiscussionBody(request);
    if (parsed.response) return parsed.response;

    const now = new Date().toISOString();

    const [created] = await db
      .insert(discussions)
      .values({
        cohortId: parent.cohortId,
        parentId: parent.id,
        userId: access.user.id,
        authorRole: access.user.role,
        content: parsed.content!,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleRouteError(error, 'POST discussion reply');
  }
}
