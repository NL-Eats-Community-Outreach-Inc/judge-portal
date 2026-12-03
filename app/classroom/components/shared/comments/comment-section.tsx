'use client';

import { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { CommentComposer } from './comment-composer';
import { CommentList } from './comment-list';
import type { ClassroomComment, CommentResponse, CommentSectionProps } from './comment-types';

const PAGE_SIZE = 20;

function getEndpoint(props: CommentSectionProps) {
  if (props.type === 'course')
    return `/api/comments/course/${encodeURIComponent(props.courseSlug)}`;
  const query = new URLSearchParams({ courseSlug: props.courseSlug, moduleSlug: props.moduleSlug });
  return `/api/comments/lesson/${encodeURIComponent(props.lessonSlug)}?${query.toString()}`;
}

async function getErrorMessage(response: Response) {
  const data = await response.json().catch(() => null);
  return (
    data?.message || data?.error_message || data?.error || `Request failed (${response.status})`
  );
}

export function CommentSection(props: CommentSectionProps) {
  const [comments, setComments] = useState<ClassroomComment[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endpoint = getEndpoint(props);

  const fetchPage = useCallback(
    async (requestedPage: number, append: boolean) => {
      const separator = endpoint.includes('?') ? '&' : '?';
      const response = await fetch(
        `${endpoint}${separator}page=${requestedPage}&pageSize=${PAGE_SIZE}`,
        { cache: 'no-store' }
      );
      if (!response.ok) throw new Error(await getErrorMessage(response));

      const data = (await response.json()) as CommentResponse;
      if (!Array.isArray(data.comments) || !data.pagination)
        throw new Error('Unexpected comments response.');

      setComments((current) => (append ? [...current, ...data.comments] : data.comments));
      setPage(data.pagination.page);
      setHasMore(data.pagination.hasMore);
      setTotal(data.pagination.total);
    },
    [endpoint]
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await fetchPage(1, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load comments.');
    } finally {
      setLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      await fetchPage(page + 1, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load more comments.');
    } finally {
      setLoadingMore(false);
    }
  }

  async function submitComment(content: string) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error(await getErrorMessage(response));
    await loadInitial();
  }

  async function updateComment(commentId: string, content: string) {
    const separator = endpoint.includes('?') ? '&' : '?';
    const response = await fetch(
      `${endpoint}${separator}commentId=${encodeURIComponent(commentId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      }
    );
    if (!response.ok) throw new Error(await getErrorMessage(response));
    await loadInitial();
  }

  async function deleteComment(commentId: string) {
    const separator = endpoint.includes('?') ? '&' : '?';
    const response = await fetch(
      `${endpoint}${separator}commentId=${encodeURIComponent(commentId)}`,
      { method: 'DELETE' }
    );
    if (!response.ok) throw new Error(await getErrorMessage(response));
    await loadInitial();
  }

  return (
    <section className="space-y-5 border-t border-border pt-6 sm:pt-8">
      <div>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold sm:text-2xl">Discussion</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {total} {total === 1 ? 'comment' : 'comments'} · Newest first
        </p>
      </div>

      <CommentComposer onSubmit={submitComment} />
      <CommentList
        comments={comments}
        loading={loading}
        loadingMore={loadingMore}
        error={error}
        hasMore={hasMore}
        currentUserId={props.currentUserId}
        viewerRole={props.viewerRole}
        onRetry={() => void loadInitial()}
        onLoadMore={() => void loadMore()}
        onSave={updateComment}
        onDelete={deleteComment}
      />
    </section>
  );
}
