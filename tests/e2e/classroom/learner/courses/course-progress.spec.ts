import { test, expect, contextFor } from '../../../support/fixtures';
import { getSeededLearnerCourse } from '../../support/learner-course-seed';

type Progress = {
  lessonId: string;
  completed: boolean;
};

test.describe('Learner course progress', () => {
  test('course progress reflects completed lessons', async ({ browser, learnerApi }) => {
    const [{ course }, progressResponse] = await Promise.all([
      getSeededLearnerCourse(learnerApi),
      learnerApi.get('/api/learner/progress'),
    ]);

    expect(progressResponse.ok()).toBeTruthy();
    const progressResult = await progressResponse.json();

    const progress: Progress[] = Array.isArray(progressResult)
      ? progressResult
      : (progressResult.data ?? []);

    const completedIds = new Set(
      progress.filter((record) => record.completed).map((record) => record.lessonId)
    );

    const completedCount = course.lessons.filter((lesson) => completedIds.has(lesson.id)).length;

    const totalLessons = course.lessons.length;

    const expectedPercentage =
      totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

    const context = await contextFor(browser, 'learner');

    try {
      const page = await context.newPage();

      await page.goto(`/classroom/learner/courses/${course.course.slug}`);

      const progressBar = page.getByRole('progressbar', {
        name: 'Course completion',
      });

      await expect(progressBar).toBeVisible();

      await expect(progressBar).toHaveAttribute('aria-valuenow', String(expectedPercentage));

      await expect(
        page.getByText(`${completedCount} of ${totalLessons} lessons`, {
          exact: true,
        })
      ).toBeVisible();

      // The completed percentage should also appear in the course statistics.
      await expect(page.getByText(`${expectedPercentage}%`, { exact: true })).toBeVisible();

      // Reload and verify that progress remains consistent.
      await page.reload();

      await expect(progressBar).toHaveAttribute('aria-valuenow', String(expectedPercentage));

      await expect(
        page.getByText(`${completedCount} of ${totalLessons} lessons`, {
          exact: true,
        })
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
