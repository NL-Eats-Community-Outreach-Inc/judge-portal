export type ProfileRole = 'learner' | 'teacher';

export type ProfileDisplayMode = 'compact' | 'standard' | 'full';

export interface PublicProfile {
  userId: string;
  displayName: string;
  avatarPath: string | null;
  bio: string | null;
  roles: ProfileRole[];
}

export interface ProfileRendererProps {
  profile: PublicProfile;
  mode?: ProfileDisplayMode;
  className?: string;
  href?: string;
}

export interface ProfileAvatarProps {
  displayName: string;
  avatarPath: string | null;
  size?: number;
  className?: string;
}
