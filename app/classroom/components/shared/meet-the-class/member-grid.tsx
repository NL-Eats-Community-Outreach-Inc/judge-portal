'use client';

import { RefreshCw, Search, UserRound } from 'lucide-react';

import { ProfileCard } from '@/app/classroom/components/shared/profile/profile-card';
import type { PublicProfile } from '@/app/classroom/components/shared/profile/profile-types';

interface MemberGridProps {
  members: PublicProfile[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function MemberGrid({ members, loading, error, onRetry }: MemberGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            key={index}
            className="h-32 animate-pulse rounded-xl border border-border bg-muted/50"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 p-8 text-center">
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  if (members.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center">
        <UserRound className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
        <h3 className="font-semibold">No class members yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Students and teachers will appear here when they join the classroom.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {members.map((member) => (
        <ProfileCard key={member.userId} profile={member} className="min-w-0" />
      ))}
    </div>
  );
}

export function MemberGridEmptySearch() {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      <Search className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
      <h3 className="font-semibold">No matching members</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Try searching for a different name or role.
      </p>
    </div>
  );
}
