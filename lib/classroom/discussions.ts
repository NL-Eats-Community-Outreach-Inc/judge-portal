import { and, eq } from 'drizzle-orm';

import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { userRoles, cohorts } from '@/lib/db/schema';
import { canAccessCohort } from '@/lib/classroom/cohorts';
import { sendApiError } from '@/lib/utils/api-errors';

export const DISCUSSION_ROLES = ['learner', 'teacher', 'admin', 'super_admin'] as const;

export type DiscussionRole = (typeof DISCUSSION_ROLES)[number];

export async function getDiscussionUser() {
  const user = await authServer.getUser();

  if (!user) {
    return {
      user: null,
      response: sendApiError(401, 'UNAUTHORIZED', 'Authentication required'),
    };
  }

  if (!DISCUSSION_ROLES.includes(user.role as DiscussionRole)) {
    return {
      user: null,
      response: sendApiError(403, 'FORBIDDEN', 'Discussion access denied'),
    };
  }

  const role = user.role as DiscussionRole;

  const [assignment] = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(and(eq(userRoles.userId, user.id), eq(userRoles.role, role)))
    .limit(1);

  if (!assignment) {
    return {
      user: null,
      response: sendApiError(403, 'FORBIDDEN', 'Matching role assignment required'),
    };
  }

  return {
    user: { ...user, role },
    response: null,
  };
}

export async function requireCohortAccess(
  user: { id: string; role: DiscussionRole },
  cohortId: string
) {
  const actor = {
    id: user.id,
    role: user.role === 'super_admin' ? 'admin' : user.role,
  };

  return canAccessCohort(actor, cohortId);
}

function getDateInTimezone(timezone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export async function isDiscussionWindowOpen(cohortId: string) {
  const [cohort] = await db
    .select({
      status: cohorts.status,
      startDate: cohorts.startDate,
      endDate: cohorts.endDate,
      timezone: cohorts.timezone,
    })
    .from(cohorts)
    .where(eq(cohorts.id, cohortId))
    .limit(1);

  if (!cohort || cohort.status !== 'active') return false;

  const today = getDateInTimezone(cohort.timezone);

  return today >= cohort.startDate && today <= cohort.endDate;
}

export async function parseDiscussionBody(request: Request) {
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
      response: sendApiError(400, 'BAD_REQUEST', 'Content must be a string'),
    };
  }

  const trimmed = content.trim();

  if (!trimmed || trimmed.length > 10000) {
    return {
      content: null,
      response: sendApiError(
        400,
        'VALIDATION_ERROR',
        'Content must contain between 1 and 10000 characters'
      ),
    };
  }

  return { content: trimmed, response: null };
}

export function isDiscussionAdmin(role: DiscussionRole) {
  return role === 'admin' || role === 'super_admin';
}
