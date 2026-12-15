import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ProfileAvatar } from './profile-avatar';
import type { ProfileRendererProps } from './profile-types';

function roleLabel(role: 'learner' | 'teacher') {
  return role === 'teacher' ? 'Teacher' : 'Student';
}

/**
 * compact: avatar + name, suitable for comments.
 * standard: avatar + name + role + bio, suitable for directories.
 * full: larger identity presentation, suitable for profile pages.
 */
export function ProfileRenderer({
  profile,
  mode = 'standard',
  className,
  href,
}: ProfileRendererProps) {
  const avatarSize = mode === 'full' ? 104 : mode === 'compact' ? 36 : 64;

  const content = (
    <div
      className={cn(
        'flex min-w-0 items-center gap-3',
        mode === 'full' && 'flex-col text-center',
        className
      )}
    >
      <ProfileAvatar
        displayName={profile.displayName}
        avatarPath={profile.avatarPath}
        size={avatarSize}
      />

      <div className={cn('min-w-0', mode === 'full' && 'w-full')}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="truncate font-semibold text-foreground">{profile.displayName}</span>
          {mode !== 'compact' &&
            profile.roles.map((role) => (
              <span
                key={role}
                className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"
              >
                {roleLabel(role)}
              </span>
            ))}
        </div>

        {mode !== 'compact' && profile.bio && (
          <p
            className={cn(
              'mt-1 text-sm text-muted-foreground',
              mode === 'standard' && 'line-clamp-2',
              mode === 'full' && 'mx-auto max-w-xl whitespace-pre-wrap'
            )}
          >
            {profile.bio}
          </p>
        )}
      </div>
    </div>
  );

  if (!href) return content;

  return (
    <Link
      href={href}
      className="block rounded-lg outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </Link>
  );
}
