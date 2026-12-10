import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST, PATCH, DELETE } from '@/app/api/comments/course/[courseSlug]/route';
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
const context = { params: Promise.resolve({ courseSlug: 'engineering-101' }) };
const request = (method: string, body?: unknown, query = '') =>
  new Request(`http://localhost/api/comments/course/engineering-101${query}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const course = { id: 'course-1' };
const comment = {
  id: 'comment-1',
  content: 'A useful comment',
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

describe('course comments API', () => {
  it('requires an authenticated classroom user', async () => {
    getCommentUserMock.mockResolvedValue({
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    } as never);
    const response = await GET(request('GET'), context);
    expect(response.status).toBe(401);
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it('returns paginated comments with author metadata', async () => {
    mockSelectSequence(
      dbMock.select,
      [course],
      [comment],
      [{ total: 1 }],
      [{ userId: learner.id, role: 'learner' }]
    );

    const response = await GET(request('GET', undefined, '?page=1&pageSize=20'), context);
    expect(await expectJson(response)).toMatchObject({
      comments: [
        {
          id: 'comment-1',
          content: 'A useful comment',
          author: { userId: learner.id, displayName: 'Learner One', roles: ['learner'] },
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1, hasMore: false },
    });
  });

  it('creates a comment for the signed-in learner', async () => {
    mockSelectSequence(dbMock.select, [course]);
    const created = { id: 'comment-2', courseId: course.id, userId: learner.id, content: 'Hello' };
    const returning = vi.fn().mockResolvedValue([created]);
    const values = vi.fn().mockReturnValue({ returning });
    dbMock.insert.mockReturnValue({ values } as never);

    const response = await POST(request('POST', { content: '  Hello  ' }), context);
    expect(response.status).toBe(201);
    expect(await expectJson(response, 201)).toEqual(created);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ courseId: course.id, userId: learner.id, content: 'Hello' })
    );
  });

  it('rejects blank comment content without inserting', async () => {
    mockSelectSequence(dbMock.select, [course]);
    const response = await POST(request('POST', { content: '   ' }), context);
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(dbMock.insert).not.toHaveBeenCalled();
  });

  it('allows the author to edit their own comment', async () => {
    mockSelectSequence(dbMock.select, [course]);
    const updated = { id: 'comment-1', content: 'Updated text' };
    const { set } = mockUpdate([updated]);

    const response = await PATCH(
      request('PATCH', { content: 'Updated text' }, '?commentId=comment-1'),
      context
    );
    expect(await expectJson(response)).toEqual(updated);
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ content: 'Updated text' }));
  });

  it('allows teachers to moderate comments by other users', async () => {
    getCommentUserMock.mockResolvedValue({ user: teacher, isTeacher: true } as never);
    mockSelectSequence(dbMock.select, [course]);
    mockUpdate([{ id: 'comment-1' }]);

    const response = await DELETE(request('DELETE', undefined, '?commentId=comment-1'), context);
    expect(await expectJson(response)).toEqual({ success: true, id: 'comment-1' });
  });

  it('returns 404 when a learner tries to delete another user comment', async () => {
    mockSelectSequence(dbMock.select, [course]);
    mockUpdate([]);

    await expectApiError(
      await DELETE(
        request('DELETE', undefined, '?commentId=comment-owned-by-someone-else'),
        context
      ),
      404,
      'NOT_FOUND'
    );
  });
});
