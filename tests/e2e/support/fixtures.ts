import {
  test as base,
  request,
  type APIRequestContext,
  type Browser,
  type BrowserContextOptions,
} from '@playwright/test';
import { ACCOUNTS, storageStatePath, type RoleKey } from './accounts';

type RoleApis = { [K in RoleKey as `${K}Api`]: APIRequestContext };

export const test = base.extend<RoleApis>({
  adminApi: async ({}, use) => useApi('admin', use),
  judge1Api: async ({}, use) => useApi('judge1', use),
  judge2Api: async ({}, use) => useApi('judge2', use),
  judge3Api: async ({}, use) => useApi('judge3', use),
  learnerApi: async ({}, use) => useApi('learner', use),
  teacherApi: async ({}, use) => useApi('teacher', use),
  participantAApi: async ({}, use) => useApi('participantA', use),
  participantBApi: async ({}, use) => useApi('participantB', use),
  superAdminApi: async ({}, use) => useApi('superAdmin', use),
});

export { expect } from '@playwright/test';

export async function apiFor(key: RoleKey): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    storageState: storageStatePath(key),
  });
}

async function useApi(key: RoleKey, use: (api: APIRequestContext) => Promise<void>) {
  const api = await apiFor(key);
  try {
    await use(api);
  } finally {
    await api.dispose();
  }
}

export async function contextFor(
  browser: Browser,
  key: RoleKey,
  options: BrowserContextOptions = {}
) {
  return browser.newContext({
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    storageState: storageStatePath(key),
    ...options,
  });
}

export async function mobileContextFor(browser: Browser, key: RoleKey = 'learner') {
  return contextFor(browser, key, {
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
}

export { ACCOUNTS };
