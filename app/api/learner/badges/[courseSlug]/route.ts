import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { authServer } from '@/lib/auth';
import { handleRouteError } from '@/lib/utils/api-errors';
import {
  courses,
  modules,
  lessons,
  learnerProgress,
  courseBadges,
  learnerBadges,
} from '@/lib/db/schema';

/**
 * GET /api/learner/badges/[courseSlug]
 *
 * Retrieves the badge and course completion status
 * for the authenticated learner.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseSlug: string }> }
) {
  try {
    const user = await authServer.requireAnyRole(['learner', 'teacher']);
    const { courseSlug } = await params;

    // Find the badge associated with this course.
    const [badge] = await db
      .select({
        id: courseBadges.id,
        courseSlug: courseBadges.courseSlug,
        name: courseBadges.name,
        description: courseBadges.description,
        imagePath: courseBadges.imagePath,
        displayOrder: courseBadges.displayOrder,
      })
      .from(courseBadges)
      .where(eq(courseBadges.courseSlug, courseSlug))
      .limit(1);

    if (!badge) {
      return NextResponse.json({ error: 'Course badge not found' }, { status: 404 });
    }

    // Retrieve every lesson belonging to this course.
    const courseLessons = await db
      .select({
        lessonId: lessons.id,
      })
      .from(lessons)
      .innerJoin(modules, eq(lessons.moduleId, modules.id))
      .innerJoin(courses, eq(modules.courseId, courses.id))
      .where(eq(courses.slug, courseSlug));

    // Retrieve only the learner's completed lessons.
    const completedLessons = await db
      .select({
        lessonId: learnerProgress.lessonId,
      })
      .from(learnerProgress)
      .where(and(eq(learnerProgress.userId, user.id), eq(learnerProgress.completed, true)));

    const completedLessonIds = new Set(completedLessons.map((progress) => progress.lessonId));

    const totalLessons = courseLessons.length;

    const completedCount = courseLessons.filter((lesson) =>
      completedLessonIds.has(lesson.lessonId)
    ).length;

    // A course with no lessons must not count as completed.
    const completed = totalLessons > 0 && completedCount === totalLessons;

    // Check whether this learner has earned this specific badge.
    const [earnedBadge] = await db
      .select({
        earnedAt: learnerBadges.earnedAt,
      })
      .from(learnerBadges)
      .where(and(eq(learnerBadges.badgeId, badge.id), eq(learnerBadges.userId, user.id)))
      .limit(1);

    return NextResponse.json({
      ...badge,
      completed,
      totalLessons,
      completedCount,
      earned: Boolean(earnedBadge),
      earnedAt: earnedBadge?.earnedAt ?? null,
    });
  } catch (error) {
    return handleRouteError(error, 'Error fetching course badge');
  }
}
