import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST, PATCH, DELETE } from '@/app/api/comments/lesson/[lessonSlug]/route';
import { db } from '@/lib/db';
import { getCommentUser } from '@/lib/classroom/comments';
import { mockSelectSequence, resetDbMock, type DbMock } from '@/tests/unit/test-utils/mock-db';
import { fakeUser, expectApiError, expectJson } from '@/tests/unit/test-utils/route-harness';

vi.mock('@/lib/db', async () => {
  const { buildDbMock } = await import('@/tests/unit/test-utils/mock-db');
  return { db: buildDbMock() };
});

vi.mock('@/lib/classroom/comments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/classroom/comments')>();
  return { ...actual, getCommentUser: vi.fn() };
});

const dbMock = db as unknown as DbMock;
const getCommentUserMock = vi.mocked(getCommentUser);
const learner = fakeUser('learner');
const teacher = fakeUser('teacher');
const context = { params: Promise.resolve({ lessonSlug: 'intro-to-circuits' }) };
const query = '?courseSlug=engineering-101&moduleSlug=week-1';
const request = (method: string, body?: unknown, extraQuery = query) =>
  new Request(`http://localhost/api/comments/lesson/intro-to-circuits${extraQuery}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const lesson = { id: 'lesson-1' };
const comment = {
  id: 'comment-1',
  content: 'A useful lesson comment',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  userId: learner.id,
  displayName: 'Learner One',
  avatarPath: null,
};

function mockUpdate(result: unknown[]) {
  const returning = vi.fn().mockResolvedValue(result);
  const where = vi.fn().mockReturnValue({ returning });
  const set = vi.fn().mockReturnValue({ where });
  dbMock.update.mockReturnValue({ set } as never);
  return { set, where, returning };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetDbMock(dbMock);
  getCommentUserMock.mockResolvedValue({ user: learner, isTeacher: false } as never);
});

describe('lesson comments API', () => {
  it('returns 404 when course or module scope is missing', async () => {
    await expectApiError(await GET(request('GET', undefined, ''), context), 404, 'NOT_FOUND');
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it('returns comments with author roles and pagination', async () => {
    mockSelectSequence(
      dbMock.select,
      [lesson],
      [comment],
      [{ total: 1 }],
      [{ userId: learner.id, role: 'learner' }]
    );

    const response = await GET(request('GET', undefined, `${query}&page=1&pageSize=20`), context);
    expect(await expectJson(response)).toMatchObject({
      comments: [
        {
          id: 'comment-1',
          content: 'A useful lesson comment',
          author: { userId: learner.id, roles: ['learner'] },
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1, hasMore: false },
    });
  });

  it('creates a lesson comment for the signed-in learner', async () => {
    mockSelectSequence(dbMock.select, [lesson]);
    const created = {
      id: 'comment-2',
      lessonId: lesson.id,
      userId: learner.id,
      content: 'Question',
    };
    const returning = vi.fn().mockResolvedValue([created]);
    const values = vi.fn().mockReturnValue({ returning });
    dbMock.insert.mockReturnValue({ values } as never);

    const response = await POST(request('POST', { content: 'Question' }), context);
    expect(response.status).toBe(201);
    expect(await expectJson(response, 201)).toEqual(created);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ lessonId: lesson.id, userId: learner.id, content: 'Question' })
    );
  });

  it('rejects malformed comment bodies', async () => {
    mockSelectSequence(dbMock.select, [lesson]);
    const malformed = new Request(
      `http://localhost/api/comments/lesson/intro-to-circuits${query}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{bad json',
      }
    );
    const response = await POST(malformed, context);
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(dbMock.insert).not.toHaveBeenCalled();
  });

  it('returns 404 when the author cannot edit a different user comment', async () => {
    mockSelectSequence(dbMock.select, [lesson]);
    const returning = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    dbMock.update.mockReturnValue({ set } as never);

    await expectApiError(
      await PATCH(
        request('PATCH', { content: 'Attempted edit' }, `${query}&commentId=other-comment`),
        context
      ),
      404,
      'NOT_FOUND'
    );
  });

  it('allows a teacher to remove a lesson comment', async () => {
    getCommentUserMock.mockResolvedValue({ user: teacher, isTeacher: true } as never);
    mockSelectSequence(dbMock.select, [lesson]);
    mockUpdate([{ id: 'comment-1' }]);

    const response = await DELETE(
      request('DELETE', undefined, `${query}&commentId=comment-1`),
      context
    );
    expect(await expectJson(response)).toEqual({ success: true, id: 'comment-1' });
  });

  it('requires course and module identifiers to resolve the lesson', async () => {
    await expectApiError(
      await POST(request('POST', { content: 'Hello' }, '?courseSlug=engineering-101'), context),
      404,
      'NOT_FOUND'
    );
    expect(dbMock.insert).not.toHaveBeenCalled();
  });
});
