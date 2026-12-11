import { test, expect, mobileContextFor } from '../../../support/fixtures';

test.describe('Mobile learner navigation', () => {
  test('displays the mobile bottom navigation', async ({ browser }) => {
    const context = await mobileContextFor(browser);
    const page = await context.newPage();

    try {
      await page.goto('/classroom/learner');

      const navigation = page.getByRole('navigation', {
        name: 'Learner mobile navigation',
      });

      await expect(navigation).toBeVisible();

      await expect(
        navigation.getByRole('link', {
          name: 'Home',
          exact: true,
        })
      ).toBeVisible();

      await expect(
        navigation.getByRole('link', {
          name: 'Learning',
          exact: true,
        })
      ).toBeVisible();

      await expect(
        navigation.getByRole('button', {
          name: 'Open search',
        })
      ).toBeVisible();

      await expect(page.locator('aside.w-16')).toBeHidden();

      await expect(page.locator('div.fixed.left-0.top-0.z-40 > aside')).toBeHidden();
    } finally {
      await context.close();
    }
  });

  test('navigates between dashboard and catalogue', async ({ browser }) => {
    const context = await mobileContextFor(browser);
    const page = await context.newPage();

    page.on('console', (message) => {
      if (message.type() === 'error') {
        console.log('[Browser Error]', message.text());
      }
    });

    page.on('pageerror', (error) => {
      console.log('[Page Error]', error.message);
    });

    page.on('requestfailed', (request) => {
      console.log(
        '[Request Failed]',
        request.method(),
        request.url(),
        request.failure()?.errorText
      );
    });

    try {
      console.log('STEP 1: Opening dashboard');
      await page.goto('/classroom/learner');

      const navigation = page.getByRole('navigation', {
        name: 'Learner mobile navigation',
      });

      console.log('STEP 2: Checking navigation');
      await expect(navigation).toBeVisible({ timeout: 5000 });

      console.log('STEP 3: Clicking Learning');
      await navigation
        .getByRole('link', {
          name: 'Learning',
          exact: true,
        })
        .click();

      console.log('STEP 4: Waiting for catalogue URL');
      await expect(page).toHaveURL(/\/classroom\/learner\/courses\/?$/, { timeout: 10000 });

      console.log('STEP 5: Checking catalogue heading');
      await expect(page.getByRole('heading', { name: 'All courses' })).toBeVisible({
        timeout: 10000,
      });

      console.log('STEP 6: Checking mobile navigation');
      await expect(navigation).toBeVisible({ timeout: 5000 });

      console.log('STEP 7: Checking Home link');
      const home = navigation.getByRole('link', {
        name: 'Home',
        exact: true,
      });

      await expect(home).toBeVisible({ timeout: 5000 });

      console.log('STEP 8: Clicking Home');
      await home.click({ timeout: 5000 });

      console.log('STEP 9: Waiting for dashboard URL');
      await expect(page).toHaveURL(/\/classroom\/learner\/?$/, { timeout: 10000 });

      console.log('STEP 10: Checking dashboard heading');
      await expect(page.getByRole('heading', { name: 'My Learning' })).toBeVisible({
        timeout: 10000,
      });

      console.log('SUCCESS: Navigation test completed');
    } finally {
      await context.close();
    }
  });

  test('opens and closes the mobile search overlay', async ({ browser }) => {
    const context = await mobileContextFor(browser);
    const page = await context.newPage();

    try {
      await page.goto('/classroom/learner');

      const navigation = page.getByRole('navigation', {
        name: 'Learner mobile navigation',
      });

      await navigation
        .getByRole('button', {
          name: 'Open search',
        })
        .click();

      const dialog = page.getByRole('dialog', {
        name: 'Search',
      });

      await expect(dialog).toBeVisible();

      await expect(dialog.getByPlaceholder('Search courses...')).toBeVisible();

      await dialog
        .getByRole('button', {
          name: 'Close search',
        })
        .click();

      await expect(dialog).toBeHidden();

      // Search should also close using Escape.
      await navigation
        .getByRole('button', {
          name: 'Open search',
        })
        .click();

      await expect(dialog).toBeVisible();

      await page.keyboard.press('Escape');

      await expect(dialog).toBeHidden();
    } finally {
      await context.close();
    }
  });
});
