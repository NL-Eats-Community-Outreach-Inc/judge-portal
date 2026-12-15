'use client';

import Image from 'next/image';
import { CommentActions } from './comment-actions';
import type { ClassroomComment, CommentRole } from './comment-types';

interface CommentItemProps {
  comment: ClassroomComment;
  currentUserId?: string;
  viewerRole: CommentRole;
  onSave: (commentId: string, content: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'NU'
  );
}

function formatCommentDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function getAvatarUrl(path: string | null) {
  if (!path) return null;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) return null;
  return `${baseUrl.replace(/\/$/, '')}/storage/v1/object/public/avatars/${path.split('/').map(encodeURIComponent).join('/')}`;
}

export function CommentItem({
  comment,
  currentUserId,
  viewerRole,
  onSave,
  onDelete,
}: CommentItemProps) {
  const isOwner = Boolean(currentUserId && currentUserId === comment.author.userId);
  const imageUrl = getAvatarUrl(comment.author.avatarPath);

  return (
    <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt=""
            width={40}
            height={40}
            unoptimized
            className="h-10 w-10 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-xs font-semibold text-violet-700 dark:text-violet-300"
          >
            {getInitials(comment.author.displayName)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold">{comment.author.displayName}</h3>
            {comment.author.roles.map((role) => (
              <span
                key={role}
                className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground"
              >
                {role}
              </span>
            ))}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatCommentDate(comment.createdAt)}
            {comment.updatedAt !== comment.createdAt && ' · Edited'}
          </p>
        </div>
      </div>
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
