import { test, expect, mobileContextFor } from '../../../support/fixtures';
import { getSeededLearnerLesson } from '../../support/learner-course-seed';

type LessonDetail = {
  lesson: { title: string; slug: string };
  content: { title: string };
};

test.describe('Mobile lesson viewer', () => {
  test('displays seeded lesson content correctly on mobile', async ({ browser, learnerApi }) => {
    const selected = await getSeededLearnerLesson(learnerApi, 'textOnly');
    const detail = selected.detail as LessonDetail;
    const context = await mobileContextFor(browser);
    try {
      const page = await context.newPage();
      await page.goto(
        `/classroom/learner/courses/${selected.course.course.slug}/module/${selected.moduleData.slug}/lessons/${detail.lesson.slug}`
      );
      await expect(page).toHaveURL(
        /\/classroom\/learner\/courses\/[^/]+\/module\/[^/]+\/lessons\/[^/]+/
      );
      await expect(
        page.getByRole('heading', { level: 1 }).filter({ hasNotText: 'Student Portal' })
      ).toBeVisible();
      await expect(
        page.getByRole('navigation', { name: 'Learner mobile navigation' })
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'All courses', exact: true })).toBeVisible();
      await expect(
        page
          .getByRole('heading', { name: 'Finished this lesson?' })
          .or(page.getByRole('heading', { name: 'Lesson completed!' }))
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      ).toBe(false);
    } finally {
      await context.close();
    }
  });

  test('seeded lesson video fits within the mobile viewport', async ({ browser, learnerApi }) => {
    const selected = await getSeededLearnerLesson(learnerApi, 'videoOnly');
    const context = await mobileContextFor(browser);
    try {
      const page = await context.newPage();
      await page.goto(
        `/classroom/learner/courses/${selected.course.course.slug}/module/${selected.moduleData.slug}/lessons/${selected.lesson.slug}`
      );
      await expect(page.getByText('Video lesson', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Play lesson video' }).click();
      const player = page.locator('mux-player');
      await expect(player).toBeVisible();
      const playerBox = await player.boundingBox();
      expect(playerBox).not.toBeNull();
      expect(playerBox!.width).toBeLessThanOrEqual(393);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      ).toBe(false);
    } finally {
      await context.close();
    }
  });
});
