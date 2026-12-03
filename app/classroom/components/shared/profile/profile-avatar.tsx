import Image from 'next/image';
import { cn } from '@/lib/utils';
import type { ProfileAvatarProps } from './profile-types';

function getAvatarUrl(path: string | null): string | null {
  if (!path) return null;

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl) return null;

  const safePath = path.split('/').map(encodeURIComponent).join('/');
  return `${baseUrl.replace(/\/$/, '')}/storage/v1/object/public/avatars/${safePath}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export function ProfileAvatar({
  displayName,
  avatarPath,
  size = 48,
  className,
}: ProfileAvatarProps) {
  const avatarUrl = getAvatarUrl(avatarPath);

  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm font-semibold text-muted-foreground',
        className
      )}
      style={{ width: size, height: size }}
      aria-label={`${displayName} profile picture`}
    >
      {avatarUrl ? (
        <Image src={avatarUrl} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <span aria-hidden="true">{getInitials(displayName)}</span>
      )}
    </div>
  );
}
