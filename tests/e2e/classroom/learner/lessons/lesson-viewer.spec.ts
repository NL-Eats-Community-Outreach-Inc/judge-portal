import { test, expect, contextFor } from '../../../support/fixtures';
import type { Page } from '@playwright/test';
import { getSeededLearnerLesson } from '../../support/learner-course-seed';

type LessonDetail = {
  lesson: { id: string; title: string; slug: string };
  content: { title: string };
};

async function verifyCompletionState(page: Page) {
  const completionHeading = page.getByRole('heading', {
    name: /^(Finished this lesson\?|Lesson completed!)$/,
  });
  await expect(completionHeading).toBeVisible();
  const completeButton = page.getByRole('button', { name: 'Complete Lesson' });
  const completedButton = page.getByRole('button', { name: 'Completed' });
  await expect(completeButton.or(completedButton)).toBeVisible();
  if (await completedButton.isVisible()) await expect(completedButton).toBeDisabled();
}

test.describe('Learner lesson viewer', () => {
  test('learner can open a seeded video lesson and play its content', async ({
    browser,
    learnerApi,
  }) => {
    const selected = await getSeededLearnerLesson(learnerApi, 'videoOnly');
    const detail = selected.detail as LessonDetail;
    const context = await contextFor(browser, 'learner');

    try {
      const page = await context.newPage();
      await page.goto(
        `/classroom/learner/courses/${selected.course.course.slug}/module/${selected.moduleData.slug}/lessons/${detail.lesson.slug}`
      );
      await expect(
        page.getByRole('heading', { name: detail.content.title, exact: true })
      ).toBeVisible();
      await expect(page.getByText('Video lesson', { exact: true })).toBeVisible();
      const player = page.locator('mux-player');
      await page.getByRole('button', { name: 'Play lesson video' }).click();
      await expect(player).toBeVisible();
      await expect
        .poll(
          () =>
            player.evaluate((element) =>
              Boolean((element as HTMLElement & { playbackId?: string }).playbackId)
            ),
          { timeout: 20_000 }
        )
        .toBe(true);
      await player.evaluate(async (element) => {
        await (element as HTMLElement & { play: () => Promise<void> }).play();
      });
      await expect
        .poll(
          () =>
            player.evaluate((element) => ({
              paused: (element as HTMLElement & { paused: boolean }).paused,
              currentTime: (element as HTMLElement & { currentTime: number }).currentTime,
            })),
          { timeout: 30_000 }
        )
        .toMatchObject({ paused: false });
      await expect
        .poll(
          () =>
            player.evaluate(
              (element) => (element as HTMLElement & { currentTime: number }).currentTime
            ),
          { timeout: 30_000 }
        )
        .toBeGreaterThan(0);
      await verifyCompletionState(page);
      await expect(page.getByRole('link', { name: 'All courses', exact: true })).toHaveAttribute(
        'href',
        '/classroom/learner/courses'
      );
    } finally {
      await context.close();
    }
  });
});
