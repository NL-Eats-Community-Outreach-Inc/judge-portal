'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, MessageCircle, Pin, RefreshCw } from 'lucide-react';
import { CommentActions } from '../comments/comment-actions';
import { CommentAuthor } from '../comments/comment-item';
import { CommentComposer } from '../comments/comment-composer';
import { getApiErrorMessage } from '../comments/comment-utils';
import type {
  ClassroomDiscussion,
  DiscussionDetailResponse,
  DiscussionReply,
  DiscussionRole,
} from './discussion-types';

interface DiscussionPostProps {
  discussion: ClassroomDiscussion;
  currentUserId: string;
  role: DiscussionRole;
  onRefresh: () => Promise<void>;
  onReply: (discussionId: string, content: string) => Promise<void>;
  onSave: (id: string, content: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onPin: (id: string, value: boolean) => Promise<void>;
}

function ReplyItem({
  reply,
  currentUserId,
  role,
  onSave,
  onDelete,
}: {
  reply: DiscussionReply;
  currentUserId: string;
  role: DiscussionRole;
  onSave: (id: string, content: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  return (
    <article className="relative border-l-2 border-violet-300/70 py-1 pl-4 dark:border-violet-800 sm:pl-5">
      <div className="min-w-0">
        <CommentAuthor
          displayName={reply.author.displayName}
          avatarPath={reply.author.avatarPath}
          role={reply.author.role}
          createdAt={reply.createdAt}
          updatedAt={reply.updatedAt}
          compact
        />
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
          {reply.content}
        </p>
        <CommentActions
          content={reply.content}
          canEdit={currentUserId === reply.author.userId}
          canDelete={role === 'teacher'}
          itemLabel="reply"
          deleteConfirmation="Delete this reply?"
          onSave={(content) => onSave(reply.id, content)}
          onDelete={() => onDelete(reply.id)}
        />
      </div>
    </article>
  );
}

export function DiscussionPost({
  discussion,
  currentUserId,
  role,
  onRefresh,
  onReply,
  onSave,
  onDelete,
  onPin,
}: DiscussionPostProps) {
  const [expanded, setExpanded] = useState(false);
  const [replies, setReplies] = useState<DiscussionReply[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(false);

  async function toggleReplies() {
    if (!expanded && replies.length === 0 && discussion.replyCount > 0) {
      setLoadingReplies(true);
      setReplyError(null);
      try {
        const response = await fetch(`/api/discussions/${encodeURIComponent(discussion.id)}`, {
          cache: 'no-store',
        });
        if (!response.ok) throw new Error(await getApiErrorMessage(response));
        const data = (await response.json()) as DiscussionDetailResponse;
        setReplies(data.replies);
      } catch (err) {
        setReplyError(err instanceof Error ? err.message : 'Unable to load replies.');
        return;
      } finally {
        setLoadingReplies(false);
      }
    }
    setExpanded((value) => !value);
  }

  async function submitReply(content: string) {
    await onReply(discussion.id, content);
    const response = await fetch(`/api/discussions/${encodeURIComponent(discussion.id)}`, {
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('Reply was posted, but the thread could not be refreshed.');
    const data = (await response.json()) as DiscussionDetailResponse;
    setReplies(data.replies);
    setExpanded(true);
    setShowComposer(false);
    await onRefresh();
  }

  return (
    <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <CommentAuthor
            displayName={discussion.author.displayName}
            avatarPath={discussion.author.avatarPath}
            role={discussion.author.role}
            createdAt={discussion.createdAt}
            updatedAt={discussion.updatedAt}
          />
        </div>
        {discussion.isPinned && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
            <Pin className="h-3 w-3" />
            Pinned
          </span>
        )}
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">
        {discussion.content}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => {
            setShowComposer((v) => !v);
            setExpanded(true);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Reply
        </button>
        <button
          type="button"
          onClick={() => void toggleReplies()}
          disabled={loadingReplies}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {loadingReplies ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
          {discussion.replyCount} {discussion.replyCount === 1 ? 'reply' : 'replies'}
        </button>
      </div>
      <CommentActions
        content={discussion.content}
        canEdit={currentUserId === discussion.author.userId}
        canDelete={role === 'teacher'}
        canPin={role === 'teacher'}
        itemLabel="discussion"
        deleteConfirmation="Delete this discussion?"
        isPinned={discussion.isPinned}
        onSave={(content) => onSave(discussion.id, content)}
        onDelete={() => onDelete(discussion.id)}
        onPin={(value) => onPin(discussion.id, value)}
      />
      {replyError && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          {replyError}{' '}
          <button type="button" onClick={() => void toggleReplies()} className="underline">
            Retry
          </button>
        </p>
      )}
      {expanded && (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          {showComposer && (
            <div className="pl-2 sm:pl-4">
              <CommentComposer
                compact
                label="Write a reply"
                placeholder="Add to the conversation..."
                submitLabel="Post reply"
                itemLabel="reply"
                onSubmit={submitReply}
              />
            </div>
          )}
          {replies.length > 0 && (
            <div className="space-y-4 pl-2 sm:pl-4">
              {replies.map((reply) => (
                <ReplyItem
                  key={reply.id}
                  reply={reply}
                  currentUserId={currentUserId}
                  role={role}
                  onSave={onSave}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
          {!showComposer && replies.length === 0 && (
            <p className="pl-2 text-xs text-muted-foreground">
              No replies yet. Be the first to respond.
            </p>
          )}
        </div>
      )}
    </article>
  );
}
