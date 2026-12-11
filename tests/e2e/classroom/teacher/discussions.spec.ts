import { test, expect, contextFor } from '../../support/fixtures';
import { readLifecycleState } from '../support/lifecycle-state';

async function postAndDeleteTeacherComment(
  page: import('@playwright/test').Page,
  commentText: string
) {
  const composer = page.getByPlaceholder(
    'Share a question, thought, or helpful resource...'
  );

  await composer.fill(commentText);
  await page.getByRole('button', { name: 'Post comment' }).click();

  const comment = page.locator('article').filter({ hasText: commentText });
  await expect(comment).toHaveCount(1);
  await expect(comment).toBeVisible();

  // Teacher comments support deletion, but not editing in this application.
  await expect(comment.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  const deleteButton = comment.getByRole('button', { name: 'Delete', exact: true });
  await expect(deleteButton).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  await deleteButton.click();

  await expect(comment).toHaveCount(0);
}

test('teacher can post and delete a course discussion comment', async ({ browser }) => {
  const state = readLifecycleState();
  const context = await contextFor(browser, 'teacher');

  try {
    const page = await context.newPage();
    await page.goto(
      `/classroom/teacher/courses/${encodeURIComponent(state.courseSlug)}/view`
    );

    await expect(
      page.getByRole('heading', { name: state.courseTitle, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Discussion', exact: true })
    ).toBeVisible();

    await postAndDeleteTeacherComment(
      page,
      `E2E teacher course comment ${Date.now().toString(36)}`
    );
  } finally {
    await context.close();
  }
});

test('teacher can post and delete a lesson discussion comment', async ({ browser }) => {
  const state = readLifecycleState();

  if (!state.moduleSlug || !state.lessonSlug || !state.lessonTitle) {
    throw new Error('Teacher setup did not persist the module and lesson details.');
  }

  const context = await contextFor(browser, 'teacher');

  try {
    const page = await context.newPage();
    await page.goto(
      `/classroom/teacher/courses/${encodeURIComponent(state.courseSlug)}` +
        `/module/${encodeURIComponent(state.moduleSlug)}` +
        `/lessons/${encodeURIComponent(state.lessonSlug)}`
    );

    await expect(
      page.getByRole('heading', { name: state.lessonTitle, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Discussion', exact: true })
    ).toBeVisible();

    await postAndDeleteTeacherComment(
      page,
      `E2E teacher lesson comment ${Date.now().toString(36)}`
    );
  } finally {
    await context.close();
  }
});
