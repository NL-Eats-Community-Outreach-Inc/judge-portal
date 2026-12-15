import { cn } from '@/lib/utils';
import { ProfileRenderer } from './profile-renderer';
import type { PublicProfile } from './profile-types';

export interface ProfileCardProps {
  profile: PublicProfile;
  href?: string;
  className?: string;
}

export function ProfileCard({ profile, href, className }: ProfileCardProps) {
  return (
    <article
      className={cn(
        'rounded-xl border border-border bg-card p-4 shadow-sm transition-colors',
        href && 'hover:border-ring/50 hover:bg-muted/20',
        className
      )}
    >
      <ProfileRenderer profile={profile} mode="standard" href={href} />
    </article>
  );
}
