import { test, expect, contextFor } from '../../support/fixtures';
import { readLifecycleState } from '../support/lifecycle-state';

test('teacher creates a module and lesson, views the lesson, and edits it', async ({ browser }) => {
  const state = readLifecycleState();
  const context = await contextFor(browser, 'teacher');

  try {
    const page = await context.newPage();
    await page.goto(`/classroom/teacher/courses/${encodeURIComponent(state.courseSlug)}`);

    await expect(page.getByRole('heading', { name: state.courseTitle, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Course content' })).toBeVisible();

    const runId = Date.now().toString(36);
    const moduleTitle = `E2E Management Module ${runId}`;
    const lessonTitle = `E2E Management Lesson ${runId}`;
    const updatedDescription = `Updated by teacher E2E ${runId}.`;

    await page.getByRole('button', { name: 'Add module' }).click();
    await page.getByLabel('Module title').fill(moduleTitle);
    await page.getByPlaceholder('What does this module cover?').fill('Created by teacher E2E.');
    await page.getByRole('button', { name: 'Create module' }).click();
    await expect(page.getByRole('status')).toContainText('Module created successfully.');

    const moduleCard = page
      .locator('section.rounded-xl')
      .filter({ has: page.getByRole('heading', { name: moduleTitle, exact: true }) })
      .last();

    await expect(moduleCard).toBeVisible();
    const addLessonButton = moduleCard.getByRole('button', { name: 'Add lesson' });
    await addLessonButton.click();

    await page.getByPlaceholder('e.g. What is engineering?').fill(lessonTitle);
    await page.getByPlaceholder('A short lesson summary').fill('Created by teacher E2E.');
    await moduleCard.getByRole('button', { name: 'Create lesson' }).click();

    const lessonLink = page
      .locator('a[href*="/classroom/teacher/courses/"]')
      .filter({ hasText: lessonTitle });
    await expect(lessonLink).toBeVisible();

    const editHref = await lessonLink.getAttribute('href');
    expect(editHref).toBeTruthy();
    expect(editHref).toContain('/edit');

    // The lesson is created with a Sanity document and opens in the editor.
    await lessonLink.click();
    await expect(page.getByRole('heading', { name: 'Edit lesson' })).toBeVisible();
    await expect(page.locator('#lesson-title')).toHaveValue(lessonTitle);

    await page.locator('#lesson-description').fill(updatedDescription);
    await page.getByRole('button', { name: 'Save lesson' }).click();
    await expect(page.getByText('Lesson saved successfully.')).toBeVisible();

    // Verify the saved lesson through its teacher-facing read-only viewer.
    const viewHref = editHref!.replace(/\/edit$/, '');
    await page.goto(viewHref);
    await expect(page.getByRole('heading', { name: lessonTitle, exact: true })).toBeVisible();
    await expect(page.getByText(updatedDescription, { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit lesson' })).toBeVisible();
  } finally {
    await context.close();
  }
});
