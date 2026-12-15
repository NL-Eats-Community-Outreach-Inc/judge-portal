import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, PATCH } from '@/app/api/profile/route';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { consumeProfileUpdate } from '@/app/classroom/components/shared/profile/consume-profile-update';
import {
  fakeUser,
  signInAs,
  signOut,
  expectApiError,
  expectJson,
  type AuthServerMock,
} from '@/tests/unit/test-utils/route-harness';
import { resetDbMock, type DbMock } from '@/tests/unit/test-utils/mock-db';

vi.mock('@/lib/auth', async () => {
  const { buildAuthServerMock } = await import('@/tests/unit/test-utils/route-harness');
  return { authServer: buildAuthServerMock() };
});

vi.mock('@/lib/db', async () => {
  const { buildDbMock } = await import('@/tests/unit/test-utils/mock-db');
  return { db: buildDbMock() };
});

vi.mock('@/app/classroom/components/shared/profile/consume-profile-update', () => ({
  consumeProfileUpdate: vi.fn(),
}));

const auth = authServer as unknown as AuthServerMock;
const dbMock = db as unknown as DbMock;
const consumeMock = vi.mocked(consumeProfileUpdate);
const user = fakeUser('learner');
const profile = {
  userId: user.id,
  displayName: 'Learner One',
  bio: 'Hello',
  avatarPath: null,
};

function mockProfileLookup(result: unknown[]) {
  const limit = vi.fn().mockResolvedValue(result);
  const where = vi.fn().mockReturnValue({ limit });
  const from = vi.fn().mockReturnValue({ where });
  dbMock.select.mockReturnValue({ from } as never);
  return { from, where, limit };
}

function mockInsert() {
  const onConflictDoNothing = vi.fn().mockResolvedValue(undefined);
  const values = vi.fn().mockReturnValue({ onConflictDoNothing });
  dbMock.insert.mockReturnValue({ values } as never);
  return { values, onConflictDoNothing };
}

function mockUpdate(result: unknown[]) {
  const returning = vi.fn().mockResolvedValue(result);
  const where = vi.fn().mockReturnValue({ returning });
  const set = vi.fn().mockReturnValue({ where });
  dbMock.update.mockReturnValue({ set } as never);
  return { set, where, returning };
}

function patch(body: unknown) {
  return PATCH(
    new Request('http://localhost/api/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  resetDbMock(dbMock);
  signInAs(auth, user);
  consumeMock.mockResolvedValue({ allowed: true, remaining: 4, limit: 5 });
});

describe('/api/profile', () => {
  it('requires authentication when reading the profile', async () => {
    signOut(auth);
    await expectApiError(await GET(), 401, 'UNAUTHORIZED');
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it('creates the profile row if needed and returns the profile', async () => {
    mockInsert();
    mockProfileLookup([profile]);

    expect(await expectJson(await GET())).toEqual({ profile });
    expect(dbMock.insert).toHaveBeenCalledOnce();
  });

  it('returns a profile error when the profile cannot be retrieved', async () => {
    mockInsert();
    mockProfileLookup([]);
    await expectApiError(await GET(), 500, 'PROFILE_ERROR');
  });

  it('trims and updates displayName and bio', async () => {
    mockInsert();
    mockProfileLookup([profile]);

    const updated = { ...profile, displayName: 'New Name', bio: 'Updated bio' };
    const { set } = mockUpdate([updated]);

    expect(
      await expectJson(await patch({ displayName: ' New Name ', bio: ' Updated bio ' }))
    ).toEqual({
      profile: updated,
    });
    expect(set).toHaveBeenCalledWith({ displayName: 'New Name', bio: 'Updated bio' });
    expect(consumeMock).toHaveBeenCalledWith(user.id);
  });

  it('allows clearing the bio with null or a blank string', async () => {
    mockInsert();
    mockProfileLookup([profile]);

    const { set } = mockUpdate([{ ...profile, bio: null }]);
    const response = await patch({ bio: '   ' });

    expect(await expectJson(response)).toEqual({ profile: { ...profile, bio: null } });
    expect(set).toHaveBeenCalledWith({ bio: null });
  });

  it('rejects fields outside the profile allowlist', async () => {
    await expectApiError(await patch({ role: 'teacher' }), 400, 'BAD_REQUEST');
    expect(consumeMock).not.toHaveBeenCalled();
    expect(dbMock.update).not.toHaveBeenCalled();
  });

  it('rejects invalid display names', async () => {
    await expectApiError(await patch({ displayName: '   ' }), 422, 'VALIDATION_ERROR');
    await expectApiError(await patch({ displayName: 'x'.repeat(41) }), 422, 'VALIDATION_ERROR');
  });

  it('rejects invalid or oversized bios', async () => {
    await expectApiError(await patch({ bio: 123 }), 422, 'VALIDATION_ERROR');
    await expectApiError(await patch({ bio: 'x'.repeat(161) }), 422, 'VALIDATION_ERROR');
  });

  it('rejects an empty update', async () => {
    await expectApiError(await patch({}), 400, 'BAD_REQUEST');
  });

  it('returns 429 when the daily update quota is exhausted', async () => {
    consumeMock.mockResolvedValue({ allowed: false, remaining: 0, limit: 5 });
    const response = await patch({ displayName: 'New Name' });
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({
      error: 'PROFILE_UPDATE_LIMIT_REACHED',
      remaining: 0,
    });
    expect(dbMock.update).not.toHaveBeenCalled();
  });

  it('returns an error when the update returns no profile row', async () => {
    mockInsert();
    mockProfileLookup([profile]);
    mockUpdate([]);

    await expectApiError(await patch({ displayName: 'New Name' }), 500, 'PROFILE_UPDATE_FAILED');
  });
});
