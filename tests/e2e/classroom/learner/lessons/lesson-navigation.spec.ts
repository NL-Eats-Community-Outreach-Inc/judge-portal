import { test, expect, contextFor } from '../../../support/fixtures';
import { getSeededLearnerLesson } from '../../support/learner-course-seed';

type LessonDetail = {
  lesson: { id: string; title: string; slug: string };
  content: { title: string };
  navigation: {
    nextLessonId: string | null;
    nextLessonTitle: string | null;
    nextLessonSlug: string | null;
    nextModuleSlug: string | null;
  };
};

test.describe('Learner lesson navigation', () => {
  test('learner can navigate to the next seeded lesson', async ({ browser, learnerApi }) => {
    const selected = await getSeededLearnerLesson(learnerApi, 'combined');
    const detail = selected.detail as LessonDetail;
    expect(detail.navigation.nextLessonSlug).toBeTruthy();
    expect(detail.navigation.nextModuleSlug).toBeTruthy();

    const context = await contextFor(browser, 'learner');
    try {
      const page = await context.newPage();
      await page.goto(
        `/classroom/learner/courses/${selected.course.course.slug}/module/${selected.moduleData.slug}/lessons/${detail.lesson.slug}`
      );
      await expect(
        page.getByRole('heading', { name: detail.content.title, exact: true })
      ).toBeVisible();
      const nextLessonLink = page.getByRole('link', { name: /Next lesson/ });
      await expect(nextLessonLink).toBeVisible();
      const expectedHref = `/classroom/learner/courses/${selected.course.course.slug}/module/${detail.navigation.nextModuleSlug}/lessons/${detail.navigation.nextLessonSlug}`;
      await expect(nextLessonLink).toHaveAttribute('href', expectedHref);
      await nextLessonLink.click();
      await expect(page).toHaveURL((url) => url.pathname === expectedHref);

      const nextDetailResponse = await learnerApi.get(
        `/api/learner/lessons/${encodeURIComponent(detail.navigation.nextLessonSlug!)}?${new URLSearchParams(
          {
            courseSlug: selected.course.course.slug,
            moduleSlug: detail.navigation.nextModuleSlug!,
          }
        )}`
      );
      expect(nextDetailResponse.ok()).toBeTruthy();
      const nextDetail = (await nextDetailResponse.json()) as LessonDetail;
      await expect(
        page.getByRole('heading', { name: nextDetail.content.title, exact: true })
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'All courses', exact: true })).toHaveAttribute(
        'href',
        '/classroom/learner/courses'
      );
    } finally {
      await context.close();
    }
  });

  test('final seeded lesson links back to its course instead of showing a next lesson', async ({
    browser,
    learnerApi,
  }) => {
    const selected = await getSeededLearnerLesson(learnerApi, 'allContent');
    const detail = selected.detail as LessonDetail;
    expect(detail.navigation.nextLessonId).toBeNull();

    const context = await contextFor(browser, 'learner');
    try {
      const page = await context.newPage();
      await page.goto(
        `/classroom/learner/courses/${selected.course.course.slug}/module/${selected.moduleData.slug}/lessons/${detail.lesson.slug}`
      );
      await expect(
        page.getByRole('heading', { name: detail.content.title, exact: true })
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'Back to course' })).toHaveAttribute(
        'href',
        `/classroom/learner/courses/${selected.course.course.slug}`
      );
      await expect(page.getByRole('link', { name: /Next lesson/ })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
