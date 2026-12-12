import { NextResponse } from 'next/server';
import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { authServer } from '@/lib/auth';
import { handleRouteError } from '@/lib/utils/api-errors';
import { courseBadges, learnerBadges } from '@/lib/db/schema';

/**
 * GET /api/learner/badges
 *
 * Retrieves the badge catalogue and the authenticated user's
 * earned status for each badge.
 */
export async function GET() {
  try {
    const user = await authServer.requireAnyRole(['learner', 'teacher']);

    const badges = await db
      .select({
        id: courseBadges.id,
        courseSlug: courseBadges.courseSlug,
        name: courseBadges.name,
        description: courseBadges.description,
        imagePath: courseBadges.imagePath,
        displayOrder: courseBadges.displayOrder,
        earnedAt: learnerBadges.earnedAt,
      })
      .from(courseBadges)
      .leftJoin(
        learnerBadges,
        and(eq(learnerBadges.badgeId, courseBadges.id), eq(learnerBadges.userId, user.id))
      )
      .orderBy(asc(courseBadges.displayOrder));

    return NextResponse.json(
      badges.map((badge) => ({
        ...badge,
        earned: badge.earnedAt !== null,
      }))
    );
  } catch (error) {
    return handleRouteError(error, 'Error fetching learner badges');
  }
}
