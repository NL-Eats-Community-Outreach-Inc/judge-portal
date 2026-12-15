import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST, DELETE } from '@/app/api/profile/avatar/route';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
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

const storageMocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  getPublicUrl: vi.fn(),
}));

vi.mock('@/lib/auth', async () => {
  const { buildAuthServerMock } = await import('@/tests/unit/test-utils/route-harness');
  return { authServer: buildAuthServerMock() };
});

vi.mock('@/lib/db', async () => {
  const { buildDbMock } = await import('@/tests/unit/test-utils/mock-db');
  return { db: buildDbMock() };
});

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/app/classroom/components/shared/profile/consume-profile-update', () => ({
  consumeProfileUpdate: vi.fn(),
}));

const auth = authServer as unknown as AuthServerMock;
const dbMock = db as unknown as DbMock;
const createClientMock = vi.mocked(createClient);
const consumeMock = vi.mocked(consumeProfileUpdate);
const user = fakeUser('learner');
const profile = { userId: user.id, displayName: 'Learner One', bio: null, avatarPath: null };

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

function requestWithAvatar(file?: File) {
  const form = new FormData();
  if (file) form.set('avatar', file);
  return new Request('http://localhost/api/profile/avatar', { method: 'POST', body: form });
}

function imageFile(type = 'image/png', size = 4, name = 'avatar.png') {
  return new File([new Uint8Array(size)], name, { type });
}

function setupStorage() {
  const bucket = {
    upload: storageMocks.upload,
    remove: storageMocks.remove,
    getPublicUrl: storageMocks.getPublicUrl,
  };
  const from = vi.fn().mockReturnValue(bucket);
  createClientMock.mockResolvedValue({ storage: { from } } as never);
  storageMocks.upload.mockResolvedValue({ error: null });
  storageMocks.remove.mockResolvedValue({ error: null });
  storageMocks.getPublicUrl.mockReturnValue({
    data: { publicUrl: 'https://cdn.example/avatar.png' },
  });
  return { from };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetDbMock(dbMock);
  signInAs(auth, user);
  consumeMock.mockResolvedValue({ allowed: true, remaining: 4, limit: 5 });
  storageMocks.upload.mockResolvedValue({ error: null });
  storageMocks.remove.mockResolvedValue({ error: null });
  storageMocks.getPublicUrl.mockReturnValue({
    data: { publicUrl: 'https://cdn.example/avatar.png' },
  });
  createClientMock.mockResolvedValue({
    storage: { from: vi.fn().mockReturnValue(storageMocks) },
  } as never);
});

describe('/api/profile/avatar', () => {
  it('requires authentication to upload an avatar', async () => {
    signOut(auth);
    await expectApiError(await POST(requestWithAvatar(imageFile())), 401, 'UNAUTHORIZED');
  });

  it('requires authentication to remove an avatar', async () => {
    signOut(auth);
    await expectApiError(await DELETE(), 401, 'UNAUTHORIZED');
  });

  it('rejects a request without an avatar file', async () => {
    await expectApiError(await POST(requestWithAvatar()), 400, 'MISSING_AVATAR');
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('rejects an empty file', async () => {
    await expectApiError(
      await POST(requestWithAvatar(imageFile('image/png', 0))),
      400,
      'EMPTY_FILE'
    );
  });

  it('rejects files larger than 5 MB', async () => {
    await expectApiError(
      await POST(requestWithAvatar(imageFile('image/png', 5 * 1024 * 1024 + 1))),
      413,
      'FILE_TOO_LARGE'
    );
  });

  it('rejects unsupported file types', async () => {
    await expectApiError(
      await POST(requestWithAvatar(imageFile('image/gif'))),
      415,
      'UNSUPPORTED_FILE_TYPE'
    );
  });

  it('returns 429 when the daily update quota is exhausted', async () => {
    consumeMock.mockResolvedValue({ allowed: false, remaining: 0, limit: 5 });
    const response = await POST(requestWithAvatar(imageFile()));
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: 'PROFILE_UPDATE_LIMIT_REACHED' });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('uploads an avatar, updates the profile, and returns its public URL', async () => {
    setupStorage();
    mockInsert();
    mockProfileLookup([profile]);
    const updated = { ...profile, avatarPath: `${user.id}/new-avatar.png` };
    const { set } = mockUpdate([updated]);

    const response = await POST(requestWithAvatar(imageFile('image/png')));
    expect(await expectJson(response)).toMatchObject({
      profile: updated,
      avatarUrl: 'https://cdn.example/avatar.png',
    });
    expect(storageMocks.upload).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^${user.id}/.+\\.png$`)),
      expect.any(File),
      { contentType: 'image/png', upsert: false }
    );
    expect(set).toHaveBeenCalledWith({ avatarPath: expect.stringMatching(/^.+\.png$/) });
  });

  it('removes the newly uploaded object if the profile update fails', async () => {
    setupStorage();
    mockInsert();
    mockProfileLookup([profile]);
    mockUpdate([]);

    await expectApiError(await POST(requestWithAvatar(imageFile())), 500, 'PROFILE_UPDATE_FAILED');
    expect(storageMocks.remove).toHaveBeenCalledWith([
      expect.stringMatching(new RegExp(`^${user.id}/`)),
    ]);
  });

  it('deletes the previous avatar only when it belongs to the signed-in user', async () => {
    setupStorage();
    const previous = { ...profile, avatarPath: `${user.id}/old.png` };
    mockInsert();
    mockProfileLookup([previous]);
    mockUpdate([{ ...previous, avatarPath: `${user.id}/new.png` }]);

    await POST(requestWithAvatar(imageFile()));
    expect(storageMocks.remove).toHaveBeenCalledWith([previous.avatarPath]);
  });

  it('does not delete an avatar path owned by another user during replacement', async () => {
    setupStorage();
    const previous = { ...profile, avatarPath: 'another-user/old.png' };
    mockInsert();
    mockProfileLookup([previous]);
    mockUpdate([{ ...previous, avatarPath: `${user.id}/new.png` }]);

    await POST(requestWithAvatar(imageFile()));
    expect(storageMocks.remove).not.toHaveBeenCalled();
  });

  it('returns the existing profile when there is no custom avatar to remove', async () => {
    setupStorage();
    mockInsert();
    mockProfileLookup([profile]);

    expect(await expectJson(await DELETE())).toEqual({
      message: 'No custom avatar to remove',
      profile,
    });
    expect(storageMocks.remove).not.toHaveBeenCalled();
  });

  it('refuses to delete an avatar path owned by another user', async () => {
    setupStorage();
    mockInsert();
    mockProfileLookup([{ ...profile, avatarPath: 'another-user/avatar.png' }]);

    await expectApiError(await DELETE(), 403, 'FORBIDDEN');
    expect(dbMock.update).not.toHaveBeenCalled();
    expect(storageMocks.remove).not.toHaveBeenCalled();
  });

  it('clears the profile path and removes the owned storage object', async () => {
    setupStorage();
    const ownedPath = `${user.id}/avatar.png`;
    mockInsert();
    mockProfileLookup([{ ...profile, avatarPath: ownedPath }]);
    const updated = { ...profile, avatarPath: null };
    const { set } = mockUpdate([updated]);

    expect(await expectJson(await DELETE())).toEqual({
      message: 'Avatar removed successfully',
      profile: updated,
    });
    expect(set).toHaveBeenCalledWith({ avatarPath: null });
    expect(storageMocks.remove).toHaveBeenCalledWith([ownedPath]);
  });
});
