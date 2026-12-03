'use client';

import { MessageSquare, RefreshCw } from 'lucide-react';
import { CommentItem } from './comment-item';
import type { ClassroomComment, CommentRole } from './comment-types';

interface CommentListProps {
  comments: ClassroomComment[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  currentUserId?: string;
  viewerRole: CommentRole;
  onRetry: () => void;
  onLoadMore: () => void;
  onSave: (commentId: string, content: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
}

export function CommentList(props: CommentListProps) {
  const {
    comments,
    loading,
    loadingMore,
    error,
    hasMore,
    currentUserId,
    viewerRole,
    onRetry,
    onLoadMore,
    onSave,
    onDelete,
  } = props;

  if (loading)
    return (
      <div className="space-y-3" aria-label="Loading comments">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl border border-border bg-muted/40" />
        ))}
      </div>
    );

  if (error && comments.length === 0) {
    return (
      <div className="rounded-xl border border-destructive/30 p-6 text-center">
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  if (comments.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <MessageSquare className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
        <h3 className="font-semibold">No comments yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Start the conversation by sharing the first comment.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          currentUserId={currentUserId}
          viewerRole={viewerRole}
          onSave={onSave}
          onDelete={onDelete}
        />
      ))}
      {hasMore && (
        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loadingMore ? 'animate-spin' : ''}`} />
            {loadingMore ? 'Loading...' : 'Load more comments'}
          </button>
        </div>
      )}
    </div>
  );
}
