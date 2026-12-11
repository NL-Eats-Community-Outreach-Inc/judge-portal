import { test, expect, contextFor } from '../../../support/fixtures';
import {
  getSeededLearnerCourse,
  getSeededLearnerLesson,
} from '../../support/learner-course-seed';

async function postLearnerComment(
  page: import('@playwright/test').Page,
  commentText: string
) {
  const composer = page.getByPlaceholder(
    'Share a question, thought, or helpful resource...'
  );

  await expect(composer).toBeVisible();
  await composer.fill(commentText);
  await page.getByRole('button', { name: 'Post comment' }).click();

  const comment = page.locator('article').filter({ hasText: commentText });
  await expect(comment).toHaveCount(1);
  await expect(comment).toBeVisible();

  // Learners can post comments, but the learner UI does not expose edit/delete.
  await expect(comment.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await expect(comment.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
}

test('learner can create a course discussion comment', async ({ browser, learnerApi }) => {
  const { course } = await getSeededLearnerCourse(learnerApi);
  const context = await contextFor(browser, 'learner');

  try {
    const page = await context.newPage();
    await page.goto(
      `/classroom/learner/courses/${encodeURIComponent(course.course.slug)}`
    );

    await expect(
      page.getByRole('heading', { name: course.course.title, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Discussion', exact: true })
    ).toBeVisible();

    await postLearnerComment(
      page,
      `E2E learner course comment ${Date.now().toString(36)}`
    );
  } finally {
    await context.close();
  }
});

test('learner can create a lesson discussion comment', async ({ browser, learnerApi }) => {
  const selected = await getSeededLearnerLesson(learnerApi, 'textOnly');
  const context = await contextFor(browser, 'learner');

  try {
    const page = await context.newPage();
    await page.goto(
      `/classroom/learner/courses/${encodeURIComponent(selected.course.course.slug)}` +
        `/module/${encodeURIComponent(selected.moduleData.slug)}` +
        `/lessons/${encodeURIComponent(selected.lesson.slug)}`
    );

    await expect(
      page.getByRole('heading', { name: selected.detail.content.title, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Discussion', exact: true })
    ).toBeVisible();

    await postLearnerComment(
      page,
      `E2E learner lesson comment ${Date.now().toString(36)}`
    );
  } finally {
    await context.close();
  }
});
