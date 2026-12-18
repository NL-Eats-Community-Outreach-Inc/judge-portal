'use client';

import Image from 'next/image';
import { CommentActions } from './comment-actions';
import type { ClassroomComment, CommentRole } from './comment-types';
import { formatCommentDate, getAvatarUrl, getInitials } from './comment-utils';
export { formatCommentDate, getAvatarUrl, getInitials } from './comment-utils';

interface CommentItemProps {
  comment: ClassroomComment;
  currentUserId?: string;
  viewerRole: CommentRole;
  onSave: (commentId: string, content: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
}

export function CommentAuthor({
  displayName,
  avatarPath,
  role,
  createdAt,
  updatedAt,
  compact = false,
}: {
  displayName: string;
  avatarPath: string | null;
  role?: string | string[];
  createdAt: string;
  updatedAt?: string;
  compact?: boolean;
}) {
  const avatar = getAvatarUrl(avatarPath);
  const size = compact ? 30 : 40;
  return (
    <div className="flex items-start gap-3">
      {avatar ? (
        <Image
          src={avatar}
          alt=""
          width={size}
          height={size}
          unoptimized
          className={`${compact ? 'h-[30px] w-[30px]' : 'h-10 w-10'} shrink-0 rounded-full object-cover`}
        />
      ) : (
        <div
          aria-hidden="true"
          className={`${compact ? 'h-[30px] w-[30px] text-[10px]' : 'h-10 w-10 text-xs'} flex shrink-0 items-center justify-center rounded-full bg-violet-500/10 font-semibold text-violet-700 dark:text-violet-300`}
        >
          {getInitials(displayName)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold">{displayName}</span>
          {(Array.isArray(role) ? role : role ? [role] : []).map((value) => (
            <span
              key={value}
              className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground"
            >
              {value}
            </span>
          ))}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatCommentDate(createdAt)}
          {updatedAt && updatedAt !== createdAt && ' · Edited'}
        </p>
      </div>
    </div>
  );
}

export function CommentItem({
  comment,
  currentUserId,
  viewerRole,
  onSave,
  onDelete,
}: CommentItemProps) {
  const isOwner = Boolean(currentUserId && currentUserId === comment.author.userId);

  return (
    <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <CommentAuthor
        displayName={comment.author.displayName}
        avatarPath={comment.author.avatarPath}
        role={comment.author.roles}
        createdAt={comment.createdAt}
        updatedAt={comment.updatedAt}
      />
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">
        {comment.content}
      </p>
      <CommentActions
        content={comment.content}
        canEdit={isOwner}
        canDelete={isOwner || viewerRole === 'teacher'}
        onSave={(content) => onSave(comment.id, content)}
        onDelete={() => onDelete(comment.id)}
      />
    </article>
  );
}
