import { NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { cohortMemberships, cohorts, userProfiles, userRoles, users } from '@/lib/db/schema';
import { handleRouteError } from '@/lib/utils/api-errors';

/** Admin-only directory used by cohort learner enrollment and teacher assignment controls. */
export async function GET() {
  try {
    await authServer.requireAdmin();

    const [learners, teachers] = await Promise.all([
      db
        .select({
          userId: users.id,
          email: users.email,
          displayName: userProfiles.displayName,
          activeCohortId: cohortMemberships.cohortId,
          activeCohortName: cohorts.name,
        })
        .from(userRoles)
        .innerJoin(users, eq(users.id, userRoles.userId))
        .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
        .leftJoin(
          cohortMemberships,
          and(eq(cohortMemberships.userId, users.id), eq(cohortMemberships.status, 'active'))
        )
        .leftJoin(cohorts, eq(cohorts.id, cohortMemberships.cohortId))
        .where(eq(userRoles.role, 'learner'))
        .orderBy(asc(userProfiles.displayName), asc(users.email)),
      db
        .select({
          userId: users.id,
          email: users.email,
          displayName: userProfiles.displayName,
        })
        .from(userRoles)
        .innerJoin(users, eq(users.id, userRoles.userId))
        .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
        .where(eq(userRoles.role, 'teacher'))
        .orderBy(asc(userProfiles.displayName), asc(users.email)),
    ]);

    return NextResponse.json({ learners, teachers });
  } catch (error) {
    return handleRouteError(error, 'GET cohort people directory');
  }
}
