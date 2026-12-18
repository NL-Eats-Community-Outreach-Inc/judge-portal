'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ThemeSwitcher } from '@/components/theme-switcher';
import {
  LogOut,
  User,
  Menu,
  Settings,
  ChevronLeft,
  ArrowLeftRight,
  Check,
  Loader2,
  Camera,
  Pencil,
  X,
  GraduationCap,
} from 'lucide-react';
import { authClient } from '@/lib/auth/client';
import { ROLE_THEME, type AppRole } from '@/lib/theme';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { createPortal } from 'react-dom';

export interface AppHeaderProps {
  role: AppRole;
  title: ReactNode;
  subtitle?: ReactNode;
  titleAddon?: ReactNode;
  email?: string | null;
  onOpenSettings?: () => void;
  settingsHref?: string;
  onMobileMenuToggle?: () => void;
  backNav?: { label: string; href: string };
  actions?: ReactNode;
  sticky?: boolean;
  className?: string;
}

const ROLE_HOME: Record<AppRole, string> = {
  admin: '/admin',
  judge: '/judge',
  participant: '/participant',
  super_admin: '/super-admin',
  learner: '/classroom/learner',
  teacher: '/classroom/teacher',
};

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? value.substring(0, maxLength - 3) + '...' : value;
}

interface UserProfile {
  userId: string;
  displayName: string;
  avatarPath: string | null;
  bio: string | null;
  updatedAt: string;
}

function getAvatarUrl(path: string | null) {
  if (!path) return null;

  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!baseUrl) return null;

  const safePath = path.split('/').map(encodeURIComponent).join('/');

  return `${baseUrl}/storage/v1/object/public/avatars/${safePath}`;
}

export function AppHeader({
  role,
  title,
  subtitle,
  titleAddon,
  email,
  onOpenSettings,
  settingsHref,
  onMobileMenuToggle,
  backNav,
  actions,
  sticky = false,
  className,
}: AppHeaderProps) {
  const router = useRouter();
  const [activeRole, setActiveRole] = useState<AppRole>(role);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [sessionEmail, setSessionEmail] = useState<string | null | undefined>(email);
  const [switchingRole, setSwitchingRole] = useState<AppRole | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const [profilePanelPosition, setProfilePanelPosition] = useState({ top: 16, left: 16 });

  const theme = ROLE_THEME[activeRole];
  const RoleIcon = theme.icon;

  const [learnerCohort, setLearnerCohort] = useState<string | null>(null);

  useEffect(() => {
    if (role !== 'learner') {
      setLearnerCohort(null);
      return;
    }

    let cancelled = false;

    async function loadCohort() {
      try {
        const response = await fetch('/api/cohort');
        if (!response.ok) return;

        const data: { cohorts: { name: string }[] } = await response.json();

        if (!cancelled) {
          setLearnerCohort(data.cohorts[0]?.name ?? null);
        }
      } catch {
        console.error('Could not load learner cohort');
      }
    }

    void loadCohort();

    return () => {
      cancelled = true;
    };
  }, [role]);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const response = await fetch('/api/profile');

        if (!response.ok) return;

        const data = await response.json();

        if (!cancelled && data.profile) {
          setProfile(data.profile);
          setDisplayName(data.profile.displayName);
          setBio(data.profile.bio ?? '');
        }
      } catch {
        console.error('Could not load user profile');
      }
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setActiveRole(role);
  }, [role]);

  useEffect(() => {
    if (email !== undefined) {
      setSessionEmail(email);
    } else {
      let cancelled = false;

      authClient.getUser().then((user) => {
        if (!cancelled) setSessionEmail(user?.email ?? null);
      });

      return () => {
        cancelled = true;
      };
    }
  }, [email]);

  useEffect(() => {
    let cancelled = false;

    async function fetchRoles() {
      try {
        const response = await fetch('/api/user-roles');
        if (!response.ok) return;

        const data: { roles: AppRole[]; activeRole: AppRole } = await response.json();

        if (!cancelled) {
          setRoles(data.roles);
          setActiveRole(data.activeRole);
        }
      } catch {
        // Keep the current portal usable if role discovery fails.
      }
    }

    void fetchRoles();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push('/');
  };

  const openSettings = () => {
    if (onOpenSettings) onOpenSettings();
    else if (settingsHref) router.push(settingsHref);
  };

  const switchRole = async (nextRole: AppRole) => {
    if (nextRole === activeRole || switchingRole !== null) return;

    setSwitchingRole(nextRole);
    setRoleError(null);

    try {
      const response = await fetch('/api/user-roles/active', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setRoleError(data?.message ?? data?.error ?? 'Could not switch roles.');
        return;
      }

      setActiveRole(data.activeRole as AppRole);

      // Move to the destination portal, then refresh server-rendered data.
      router.push(ROLE_HOME[nextRole]);
      router.refresh();
    } catch {
      setRoleError('A network error occurred while switching roles.');
    } finally {
      setSwitchingRole(null);
    }
  };

  const openProfileEditor = () => {
    setDisplayName(profile?.displayName ?? '');
    setBio(profile?.bio ?? '');
    setProfileError(null);

    const triggerRect = accountTriggerRef.current?.getBoundingClientRect();
    const panelWidth = 400;
    const panelMaxHeight = Math.min(680, window.innerHeight - 32);

    if (triggerRect) {
      const isMobile = window.innerWidth < 768;
      const left = isMobile ? 16 : Math.max(16, triggerRect.left - panelWidth - 12);
      const top = Math.max(16, Math.min(triggerRect.top, window.innerHeight - panelMaxHeight - 16));

      setProfilePanelPosition({ top, left });
    } else {
      setProfilePanelPosition({ top: 16, left: 16 });
    }

    setProfileOpen(true);
  };

  const saveProfile = async () => {
    setSavingProfile(true);
    setProfileError(null);

    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, bio }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error_message ?? 'Could not save profile');
      }

      setProfile(data.profile);
      setProfileOpen(false);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const uploadAvatar = async (file?: File) => {
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileError('Only JPEG, PNG, and WebP images are supported.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Images must be 5 MB or smaller.');
      return;
    }

    setUploadingAvatar(true);
    setProfileError(null);

    try {
      const formData = new FormData();
      formData.append('avatar', file);

      const response = await fetch('/api/profile/avatar', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error_message ?? 'Could not upload avatar');
      }

      setProfile(data.profile);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not upload avatar');
    } finally {
      setUploadingAvatar(false);

      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  const removeAvatar = async () => {
    setUploadingAvatar(true);
    setProfileError(null);

    try {
      const response = await fetch('/api/profile/avatar', {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error_message ?? 'Could not remove avatar');
      }

      setProfile(data.profile);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not remove avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const hasSettings = Boolean(onOpenSettings || settingsHref);
  const displayEmail = sessionEmail ?? '';
  const username = displayEmail.split('@')[0];

  return (
    <header
      className={cn(
        'border-b border-border bg-background/80 backdrop-blur-sm shrink-0',
        sticky && 'sticky top-0 z-50',
        className
      )}
    >
      <div className="min-h-16 px-4 md:px-6 py-3 flex items-center justify-between gap-4 max-w-full overflow-hidden">
        <div className="flex items-center gap-2 md:gap-3 flex-1 min-w-0 overflow-hidden">
          {backNav && (
            <>
              <button
                type="button"
                onClick={() => router.push(backNav.href)}
                className="flex items-center gap-0.5 min-h-11 text-muted-foreground hover:text-foreground transition-colors shrink-0 py-1 px-1 -ml-1 rounded-md hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`Back to ${backNav.label}`}
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="text-xs font-medium hidden sm:inline">{backNav.label}</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0 hidden sm:block" />
            </>
          )}

          {onMobileMenuToggle && (
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden shrink-0"
              onClick={onMobileMenuToggle}
            >
              <Menu className="h-5 w-5" />
              <span className="sr-only">Open menu</span>
            </Button>
          )}

          <div
            className={cn(
              'w-8 h-8 rounded-lg flex items-center justify-center shadow-sm shrink-0',
              theme.accentBg
            )}
            aria-hidden="true"
          >
            <RoleIcon className="h-5 w-5" />
          </div>

          <div className="flex-1 min-w-0 overflow-hidden flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="font-semibold text-base md:text-xl text-foreground truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs md:text-sm text-muted-foreground hidden sm:block truncate">
                  {subtitle}
                </p>
              )}
            </div>
            {titleAddon && <div className="shrink-0">{titleAddon}</div>}
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          {actions}
          <ThemeSwitcher />

          {role === 'learner' && learnerCohort && (
            <Badge variant="secondary" className="hidden sm:inline-flex items-center gap-1 text-sm">
              <GraduationCap className="h-3 w-3" />
              {learnerCohort}
            </Badge>
          )}

          {sessionEmail === undefined ? (
            <div className="h-9 w-32 bg-muted animate-pulse rounded-md" aria-hidden="true" />
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={accountTriggerRef}
                  variant="ghost"
                  className="flex items-center gap-2 px-2 md:px-3"
                  aria-label="Account menu"
                >
                  {profile?.avatarPath ? (
                    <Image
                      src={getAvatarUrl(profile.avatarPath) ?? ''}
                      alt=""
                      width={32}
                      height={32}
                      className="h-8 w-8 rounded-full object-cover border border-border"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                      <User className="h-4 w-4" />
                    </div>
                  )}

                  <span className="text-sm font-medium hidden sm:inline">
                    {truncate(profile?.displayName ?? username, 20)}
                  </span>

                  <Badge
                    variant="outline"
                    className={cn('text-xs hidden md:inline-flex', theme.badge)}
                  >
                    {theme.label}
                  </Badge>
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onSelect={openProfileEditor}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit profile
                </DropdownMenuItem>
                <DropdownMenuItem className="sm:hidden" disabled>
                  <User className="h-4 w-4 mr-2" />
                  {truncate(displayEmail, 20)}
                </DropdownMenuItem>

                {roles.length > 1 && (
                  <>
                    <DropdownMenuItem disabled>
                      <ArrowLeftRight className="h-4 w-4 mr-2" />
                      Switch role
                    </DropdownMenuItem>

                    {roles.map((availableRole) => {
                      const option = ROLE_THEME[availableRole];
                      const OptionIcon = option.icon;
                      const isActive = availableRole === activeRole;
                      const isSwitching = switchingRole === availableRole;

                      return (
                        <DropdownMenuItem
                          key={availableRole}
                          disabled={switchingRole !== null || isActive}
                          onSelect={() => void switchRole(availableRole)}
                        >
                          <OptionIcon className="h-4 w-4 mr-2" />
                          <span>{option.label}</span>
                          {isSwitching && <Loader2 className="h-4 w-4 ml-auto animate-spin" />}
                          {isActive && <Check className="h-4 w-4 ml-auto" />}
                        </DropdownMenuItem>
                      );
                    })}
                  </>
                )}

                {roleError && (
                  <DropdownMenuItem disabled>
                    <span className="text-destructive text-xs whitespace-normal">{roleError}</span>
                  </DropdownMenuItem>
                )}

                {hasSettings && (
                  <DropdownMenuItem onSelect={openSettings}>
                    <Settings className="h-4 w-4 mr-2" />
                    Settings
                  </DropdownMenuItem>
                )}

                <DropdownMenuItem onSelect={() => void handleSignOut()}>
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {profileOpen &&
            createPortal(
              <div
                className="fixed inset-0 z-[200] bg-black/30"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) {
                    setProfileOpen(false);
                  }
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="profile-editor-title"
                  style={{
                    top: profilePanelPosition.top,
                    left: profilePanelPosition.left,
                    maxHeight: 'calc(100dvh - 32px)',
                  }}
                  className="fixed flex w-[calc(100vw-32px)] max-w-[400px] flex-col overflow-y-auto rounded-xl border border-border bg-background p-6 shadow-2xl"
                >
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 id="profile-editor-title" className="text-lg font-semibold">
                        Edit profile
                      </h2>
                      <p className="text-sm text-muted-foreground">Customize how others see you.</p>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setProfileOpen(false)}
                      aria-label="Close profile editor"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="mb-5 flex flex-col items-center gap-3">
                    <div className="relative">
                      {profile?.avatarPath ? (
                        <Image
                          src={getAvatarUrl(profile.avatarPath) ?? ''}
                          alt="Profile picture"
                          width={96}
                          height={96}
                          className="h-24 w-24 rounded-full border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-muted">
                          <User className="h-10 w-10 text-muted-foreground" />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        className="absolute bottom-0 right-0 rounded-full bg-primary p-2 text-primary-foreground shadow hover:opacity-90 disabled:opacity-50"
                        aria-label="Change profile picture"
                      >
                        {uploadingAvatar ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Camera className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => uploadAvatar(event.target.files?.[0])}
                    />

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        className="text-sm text-primary hover:underline"
                      >
                        Change picture
                      </button>

                      {profile?.avatarPath && (
                        <button
                          type="button"
                          onClick={removeAvatar}
                          disabled={uploadingAvatar}
                          className="text-sm text-destructive hover:underline"
                        >
                          Remove picture
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mb-5 space-y-2">
                    <label htmlFor="profile-display-name" className="text-sm font-medium">
                      Display name
                    </label>
                    <input
                      id="profile-display-name"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      maxLength={40}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Your display name"
                    />
                    <p className="text-right text-xs text-muted-foreground">
                      {displayName.length}/40
                    </p>
                  </div>

                  <div className="mb-5 space-y-2">
                    <label htmlFor="profile-bio" className="text-sm font-medium">
                      Bio
                    </label>
                    <textarea
                      id="profile-bio"
                      value={bio}
                      onChange={(event) => setBio(event.target.value)}
                      maxLength={160}
                      rows={3}
                      className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Tell people a little about yourself..."
                    />
                    <p className="text-right text-xs text-muted-foreground">{bio.length}/160</p>
                  </div>

                  {profileError && (
                    <p role="alert" className="mb-4 text-sm text-destructive">
                      {profileError}
                    </p>
                  )}

                  <div className="mt-auto flex justify-end gap-2 border-t border-border pt-4">
                    <Button
                      variant="outline"
                      onClick={() => setProfileOpen(false)}
                      disabled={savingProfile || uploadingAvatar}
                    >
                      Cancel
                    </Button>

                    <Button
                      onClick={() => void saveProfile()}
                      disabled={savingProfile || uploadingAvatar || !displayName.trim()}
                    >
                      {savingProfile ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        'Save changes'
                      )}
                    </Button>
                  </div>
                </div>
              </div>,
              document.body
            )}
        </div>
      </div>
    </header>
  );
}
