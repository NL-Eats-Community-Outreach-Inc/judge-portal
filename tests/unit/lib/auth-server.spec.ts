import { describe, it, expect, vi, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { authServer } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { mockSelectSequence, resetDbMock, type DbMock } from '@/tests/unit/test-utils/mock-db';

vi.mock('@/lib/db', async () => {
  const { buildDbMock } = await import('@/tests/unit/test-utils/mock-db');
  return { db: buildDbMock() };
});

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
}));

const dbMock = db as unknown as DbMock;
const getUser = vi.fn();

function session(user: { id: string; email: string } | null) {
  getUser.mockResolvedValue({
    data: { user },
    error: user ? null : new Error('no session'),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetDbMock(dbMock);

  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser },
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe('authServer.getUser', () => {
  it('returns null without a session and never reads the profile', async () => {
    session(null);

    expect(await authServer.getUser()).toBeNull();
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it('merges the profile role and organization into the auth user', async () => {
    session({ id: 'u1', email: 'a@example.com' });

    mockSelectSequence(dbMock.select, [{ role: 'admin', organizationId: 'org-1' }]);

    expect(await authServer.getUser()).toMatchObject({
      id: 'u1',
      role: 'admin',
      organizationId: 'org-1',
    });
  });
});

describe('authServer.require*', () => {
  it('requireAuth throws without a session', async () => {
    session(null);

    await expect(authServer.requireAuth()).rejects.toThrow('Authentication required');
  });

  it.each([
    ['requireAdmin', 'admin'],
    ['requireJudge', 'judge'],
    ['requireParticipant', 'participant'],
    ['requireSuperAdmin', 'super_admin'],
    ['requireLearner', 'learner'],
    ['requireTeacher', 'teacher'],
  ] as const)('%s admits only the %s role with an assignment', async (method, role) => {
    for (const actual of [
      'admin',
      'judge',
      'participant',
      'super_admin',
      'learner',
      'teacher',
    ] as const) {
      resetDbMock(dbMock);
      session({ id: 'u1', email: 'a@example.com' });

      const profile = {
        role: actual,
        organizationId: null,
      };

      if (actual === role) {
        mockSelectSequence(dbMock.select, [profile], [{ role: actual }]);

        await expect(authServer[method]()).resolves.toMatchObject({
          role,
        });
      } else {
        mockSelectSequence(dbMock.select, [profile]);

        await expect(authServer[method]()).rejects.toThrow(`${role} role required`);
      }
    }
  });

  it('rejects a user without a matching role assignment', async () => {
    session({ id: 'u1', email: 'a@example.com' });

    mockSelectSequence(dbMock.select, [{ role: 'teacher', organizationId: null }], []);

    await expect(authServer.requireTeacher()).rejects.toThrow('teacher role assignment required');
  });

  it('rejects a session whose profile row is missing', async () => {
    session({ id: 'u1', email: 'a@example.com' });

    mockSelectSequence(dbMock.select, []);

    await expect(authServer.requireJudge()).rejects.toThrow('judge role required');
  });

  it('allows either learner or teacher when both are permitted', async () => {
    for (const role of ['learner', 'teacher'] as const) {
      resetDbMock(dbMock);
      session({ id: 'u1', email: 'a@example.com' });

      mockSelectSequence(dbMock.select, [{ role, organizationId: null }], [{ role }]);

      await expect(authServer.requireAnyRole(['learner', 'teacher'])).resolves.toMatchObject({
        role,
      });
    }
  });

  it('rejects a role not included in requireAnyRole', async () => {
    session({ id: 'u1', email: 'a@example.com' });

    mockSelectSequence(dbMock.select, [{ role: 'admin', organizationId: null }]);

    await expect(authServer.requireAnyRole(['learner', 'teacher'])).rejects.toThrow(
      'One of these roles is required'
    );
  });
});
