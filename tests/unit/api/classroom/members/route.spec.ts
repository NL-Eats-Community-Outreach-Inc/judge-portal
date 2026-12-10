import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '@/app/api/classroom/members/route';
import { authServer } from '@/lib/auth';
import { getClassMembers } from '@/lib/classroom/get-class-members';
import {
  fakeUser,
  signInAs,
  signOut,
  type AuthServerMock,
} from '@/tests/unit/test-utils/route-harness';

vi.mock('@/lib/auth', async () => {
  const { buildAuthServerMock } = await import('@/tests/unit/test-utils/route-harness');
  return { authServer: buildAuthServerMock() };
});

vi.mock('@/lib/classroom/get-class-members', () => ({ getClassMembers: vi.fn() }));

const auth = authServer as unknown as AuthServerMock;
const getMembersMock = vi.mocked(getClassMembers);
const learner = fakeUser('learner');
const teacher = fakeUser('teacher');

beforeEach(() => {
  vi.clearAllMocks();
  signInAs(auth, learner);
  getMembersMock.mockResolvedValue([
    {
      userId: 'learner-1',
      displayName: 'Learner One',
      avatarPath: null,
      bio: 'Hello',
      roles: ['learner'],
    },
    {
      userId: 'teacher-1',
      displayName: 'Teacher One',
      avatarPath: 'teacher-1/avatar.png',
      bio: null,
      roles: ['teacher'],
    },
  ]);
});

describe('GET /api/classroom/members', () => {
  it('returns 401 when unauthenticated', async () => {
    signOut(auth);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ message: 'Authentication required' });
    expect(getMembersMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the user does not have a classroom role', async () => {
    signInAs(auth, fakeUser('admin'));
    const response = await GET();
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('role') });
    expect(getMembersMock).not.toHaveBeenCalled();
  });

  it('allows a learner to retrieve classroom members', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      members: [
        {
          userId: 'learner-1',
          displayName: 'Learner One',
          avatarPath: null,
          bio: 'Hello',
          roles: ['learner'],
        },
        {
          userId: 'teacher-1',
          displayName: 'Teacher One',
          avatarPath: 'teacher-1/avatar.png',
          bio: null,
          roles: ['teacher'],
        },
      ],
    });
    expect(getMembersMock).toHaveBeenCalledOnce();
  });

  it('allows a teacher to retrieve classroom members', async () => {
    signInAs(auth, teacher);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty('members');
    expect(getMembersMock).toHaveBeenCalledOnce();
  });

  it('returns an empty member list when the classroom has no members', async () => {
    getMembersMock.mockResolvedValue([]);
    const response = await GET();
    expect(await response.json()).toEqual({ members: [] });
  });

  it('returns 500 when loading members fails', async () => {
    getMembersMock.mockRejectedValue(new Error('Database unavailable'));
    const response = await GET();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: 'Unable to load classroom members.' });
  });
});
