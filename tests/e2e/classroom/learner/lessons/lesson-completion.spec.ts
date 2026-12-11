import { test, expect, contextFor } from '../../../support/fixtures';
import { getSeededLearnerLesson } from '../../support/learner-course-seed';

type Progress = { lessonId: string; completed: boolean };

test.describe('Learner lesson completion', () => {
  test('learner can complete a seeded lesson and save progress', async ({
    browser,
    learnerApi,
  }) => {
    const selected = await getSeededLearnerLesson(learnerApi, 'textOnly');
    const detail = selected.detail as {
      lesson: { id: string; slug: string };
      content: { title: string };
    };

    const progressResponse = await learnerApi.get('/api/learner/progress');
    expect(progressResponse.ok()).toBeTruthy();
    const progressResult = await progressResponse.json();
    const progress: Progress[] = Array.isArray(progressResult)
      ? progressResult
      : (progressResult.data ?? []);
    expect(
      progress.some((item) => item.lessonId === detail.lesson.id && item.completed),
      'The newly seeded lesson should start incomplete'
    ).toBe(false);

    const context = await contextFor(browser, 'learner');
    try {
      const page = await context.newPage();
      await page.goto(
        `/classroom/learner/courses/${selected.course.course.slug}/module/${selected.moduleData.slug}/lessons/${detail.lesson.slug}`
      );
      await expect(
        page.getByRole('heading', { name: detail.content.title, exact: true })
      ).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Finished this lesson?' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Complete Lesson' })).toBeEnabled();
      await page.getByRole('button', { name: 'Complete Lesson' }).click();
      await expect(page.getByRole('heading', { name: 'Lesson completed!' })).toBeVisible();
      await expect(page.getByText('Your progress has been saved.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Completed' })).toBeDisabled();

      await expect
        .poll(
          async () => {
            const response = await learnerApi.get('/api/learner/progress');
            if (!response.ok()) return false;
            const result = await response.json();
            const records: Progress[] = Array.isArray(result) ? result : (result.data ?? []);
            return records.some((item) => item.lessonId === detail.lesson.id && item.completed);
          },
          { timeout: 15_000 }
        )
        .toBe(true);

      await page.reload();
      await expect(page.getByRole('heading', { name: 'Lesson completed!' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Completed' })).toBeDisabled();
    } finally {
      await context.close();
    }
  });
});
