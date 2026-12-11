import { test, expect, contextFor } from '../../../support/fixtures';
import type { Page } from '@playwright/test';
import { getSeededLearnerLesson } from '../../support/learner-course-seed';

type Format = 'text' | 'video' | 'both';

type LessonDetail = {
  lesson: { id: string; title: string; slug: string };
  content: { title: string; contentBlocks?: Array<{ _key: string; _type: string }> };
};

async function verifyCompletionState(page: Page) {
  const completionHeading = page.getByRole('heading', {
    name: /^(Finished this lesson\?|Lesson completed!)$/,
  });
<<<<<<< HEAD

  await expect(completionHeading).toBeVisible();
  const completeButton = page.getByRole('button', { name: 'Complete Lesson' });
  const completedButton = page.getByRole('button', { name: 'Completed' });

=======
  await expect(completionHeading).toBeVisible();
  const completeButton = page.getByRole('button', { name: 'Complete Lesson' });
  const completedButton = page.getByRole('button', { name: 'Completed' });
>>>>>>> d2f6eb2 (test(classroom): add individual learner and teacher testing system)
  await expect(completeButton.or(completedButton)).toBeVisible();
  if (await completedButton.isVisible()) await expect(completedButton).toBeDisabled();
}

async function verifyLessonFormat(
  browser: Parameters<typeof contextFor>[0],
  api: Parameters<typeof getSeededLearnerLesson>[0],
  format: Format
) {
  const lessonKey = format === 'text' ? 'textOnly' : format === 'video' ? 'videoOnly' : 'combined';
  const selected = await getSeededLearnerLesson(api, lessonKey);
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

    const player = page.locator('mux-player');
    const playButton = page.getByRole('button', { name: 'Play lesson video' });
    if (format === 'video' || format === 'both') {
      await expect(playButton).toBeVisible();
      await expect(page.getByText('Video lesson', { exact: true })).toBeVisible();
      await playButton.click();
      await expect(player).toBeVisible();
    } else {
      await expect(player).toHaveCount(0);
      await expect(page.locator('.prose')).toBeVisible();
      await expect(
        page.getByText(selected.lessonState.textContent!, { exact: true })
      ).toBeVisible();
    }

    if (format === 'both') {
      await expect(page.locator('.prose')).toBeVisible();
      await expect(
        page.getByText(selected.lessonState.textContent!, { exact: true })
      ).toBeVisible();
      await expect(player).toBeVisible();
    }
    if (format === 'video') await expect(page.locator('.prose')).toHaveCount(0);
    await verifyCompletionState(page);
  } finally {
    await context.close();
  }
}

test.describe('Learner lesson content blocks', () => {
  test('text-only lessons display written material without a video player', async ({
    browser,
    learnerApi,
  }) => {
    await verifyLessonFormat(browser, learnerApi, 'text');
  });

  test('video-only lessons display a video player without written material', async ({
    browser,
    learnerApi,
  }) => {
    await verifyLessonFormat(browser, learnerApi, 'video');
  });

  test('combined lessons display both video and written material', async ({
    browser,
    learnerApi,
  }) => {
    await verifyLessonFormat(browser, learnerApi, 'both');
  });
});

test('seeded lesson renders text, video, image and file blocks together', async ({
  browser,
  learnerApi,
}) => {
  const selected = await getSeededLearnerLesson(learnerApi, 'allContent');
  const detail = selected.detail as LessonDetail;
  const blocks = detail.content.contentBlocks ?? [];
  const blockTypes = new Set(blocks.map((block) => block._type));

  for (const type of ['textBlock', 'videoBlock', 'imageBlock', 'fileBlock']) {
    expect(blockTypes.has(type), `Lesson API should return ${type}`).toBeTruthy();
  }

  const context = await contextFor(browser, 'learner');
  try {
    const page = await context.newPage();
    await page.goto(
      `/classroom/learner/courses/${encodeURIComponent(selected.course.course.slug)}/module/${encodeURIComponent(selected.moduleData.slug)}/lessons/${encodeURIComponent(selected.lesson.slug)}`
    );
    await expect(
      page.getByRole('heading', { name: detail.content.title, exact: true })
    ).toBeVisible();
    await expect(page.getByText(selected.lessonState.textContent!, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: selected.lessonState.videoTitle!, exact: true })
    ).toBeVisible();

    const playButton = page.getByRole('button', { name: 'Play lesson video' });
    await expect(playButton).toBeVisible();
    await playButton.click();
    await expect(page.locator('mux-player')).toBeVisible();

    await expect(page.getByRole('img', { name: selected.lessonState.imageAlt! })).toBeVisible();
    await expect(page.getByText(selected.lessonState.imageCaption!, { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: selected.lessonState.fileTitle!, exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(selected.lessonState.fileDescription!, { exact: true })
    ).toBeVisible();
    await expect(page.locator('pre')).toContainText(selected.lessonState.fileContent!);
    await expect(page.getByRole('link', { name: 'Download' })).toBeVisible();
    await verifyCompletionState(page);
  } finally {
    await context.close();
  }
});
