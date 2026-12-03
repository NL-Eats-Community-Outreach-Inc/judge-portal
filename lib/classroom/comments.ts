import { and, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { userRoles } from '@/lib/db/schema';
import { sendApiError } from '@/lib/utils/api-errors';

type CommentRole = 'learner' | 'teacher';

type CommentAccess =
  | {
      response: ReturnType<typeof sendApiError>;
      user: null;
      isTeacher: false;
    }
  | {
      response: null;
      user: NonNullable<Awaited<ReturnType<typeof authServer.getUser>>>;
      isTeacher: boolean;
    };

export async function getCommentUser(): Promise<CommentAccess> {
  const user = await authServer.getUser();

  if (!user) {
    return {
      response: sendApiError(401, 'UNAUTHORIZED', 'Authentication required'),
      user: null,
      isTeacher: false,
    };
  }

  if (user.role !== 'learner' && user.role !== 'teacher') {
    return {
      response: sendApiError(403, 'FORBIDDEN', 'Learner or teacher role required'),
      user: null,
      isTeacher: false,
    };
  }

  const role = user.role as CommentRole;

  const [assignment] = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(and(eq(userRoles.userId, user.id), eq(userRoles.role, role)))
    .limit(1);

  if (!assignment) {
    return {
      response: sendApiError(403, 'FORBIDDEN', 'Matching role assignment required'),
      user: null,
      isTeacher: false,
    };
  }

  return {
    response: null,
    user,
    isTeacher: role === 'teacher',
  };
}

export async function parseCommentBody(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return {
      content: null,
      response: sendApiError(400, 'BAD_REQUEST', 'Invalid JSON body'),
    };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      content: null,
      response: sendApiError(400, 'BAD_REQUEST', 'Invalid request body'),
    };
  }

  const content = (body as Record<string, unknown>).content;

  if (typeof content !== 'string') {
    return {
      content: null,
      response: sendApiError(400, 'BAD_REQUEST', 'Comment content must be a string'),
    };
  }

  const trimmed = content.trim();

  if (!trimmed || trimmed.length > 2000) {
    return {
      content: null,
      response: sendApiError(
        400,
        'VALIDATION_ERROR',
        'Comment must contain between 1 and 2000 characters'
      ),
    };
  }

  return {
    content: trimmed,
    response: null,
  };
}

export function getPagination(request: Request) {
  const params = new URL(request.url).searchParams;

  const requestedPage = Number(params.get('page') ?? 1);
  const requestedPageSize = Number(params.get('pageSize') ?? 20);

  const page = Number.isInteger(requestedPage) && requestedPage >= 1 ? requestedPage : 1;

  const pageSize =
    Number.isInteger(requestedPageSize) && requestedPageSize >= 1
      ? Math.min(requestedPageSize, 50)
      : 20;

  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}
