import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { cohortMemberships, cohortTeachers, userRoles } from '@/lib/db/schema';

export const COHORT_STATUSES = ['draft', 'active', 'completed', 'archived'] as const;
export type CohortStatus = (typeof COHORT_STATUSES)[number];

export const MEMBERSHIP_STATUSES = ['active', 'completed', 'withdrawn', 'transferred'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export type CohortActor = {
  id: string;
  role?: string | null;
};

export type CohortRouteContext = {
  params: Promise<{ cohortId: string }>;
};

/** Accept UUIDs without assuming a specific UUID version. */
export function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export function isCohortStatus(value: unknown): value is CohortStatus {
  return typeof value === 'string' && COHORT_STATUSES.includes(value as CohortStatus);
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** PostgreSQL TIME input, accepting HH:mm or HH:mm:ss. */
export function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$/.test(value);
}

/** Validate an IANA timezone identifier using the runtime's timezone database. */
export function isTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

/** Parse a JSON object body; reject arrays, primitives, and malformed JSON. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();

    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Check the persistent role assignment, not just the user's currently selected role. */
export async function hasRole(userId: string, role: 'learner' | 'teacher'): Promise<boolean> {
  const [assignment] = await db
    .select({ userId: userRoles.userId })
    .from(userRoles)
    .where(and(eq(userRoles.userId, userId), eq(userRoles.role, role)))
    .limit(1);

  return Boolean(assignment);
}

/**
 * Discussion/cohort visibility:
 * - admins can access every cohort;
 * - teachers can access only cohorts assigned to them;
 * - learners can access only their active/current cohort membership.
 *
 * Historical memberships intentionally do not grant cohort discussion access.
 */
export async function canAccessCohort(actor: CohortActor, cohortId: string): Promise<boolean> {
  if (actor.role === 'admin') return true;

  if (actor.role === 'teacher') {
    const [assignment] = await db
      .select({ id: cohortTeachers.id })
      .from(cohortTeachers)
      .where(and(eq(cohortTeachers.cohortId, cohortId), eq(cohortTeachers.teacherId, actor.id)))
      .limit(1);

    return Boolean(assignment);
  }

  if (actor.role === 'learner') {
    const [membership] = await db
      .select({ id: cohortMemberships.id })
      .from(cohortMemberships)
      .where(
        and(
          eq(cohortMemberships.cohortId, cohortId),
          eq(cohortMemberships.userId, actor.id),
          eq(cohortMemberships.status, 'active')
        )
      )
      .limit(1);

    return Boolean(membership);
  }

  return false;
}

/** Cohort naming convention required by the stakeholder specification. */
export function isCohortName(value: unknown): value is string {
  return typeof value === 'string' && /^Cohort [1-9]\\d*$/.test(value.trim());
}
