'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { GraduationCap, Users } from 'lucide-react';

import type { PublicProfile } from '@/app/classroom/components/shared/profile/profile-types';
import { MemberSearch } from './member-search';
import { MemberGrid, MemberGridEmptySearch } from './member-grid';

type ClassroomRole = 'learner' | 'teacher';

interface MeetTheClassProps {
  role: ClassroomRole;
}

export function MeetTheClass({ role }: MeetTheClassProps) {
  const [members, setMembers] = useState<PublicProfile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMembers = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/classroom/members', {
        signal,
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load class members.');
      }

      if (!Array.isArray(data.members)) {
        throw new Error('Unexpected class directory response.');
      }

      setMembers(data.members as PublicProfile[]);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadMembers(controller.signal);
    return () => controller.abort();
  }, [loadMembers]);

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;

    return members.filter(
      (member) =>
        member.displayName.toLowerCase().includes(query) ||
        member.bio?.toLowerCase().includes(query) ||
        member.roles.some((memberRole) => memberRole.toLowerCase().includes(query))
    );
  }, [members, search]);

  const studentCount = members.filter((member) => member.roles.includes('learner')).length;

  const teacherCount = members.filter((member) => member.roles.includes('teacher')).length;

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] space-y-8 px-5 py-6 sm:px-8 lg:px-10 xl:px-12">
      <section className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium text-violet-600 dark:text-violet-300">
          <GraduationCap className="h-5 w-5" />
          {role === 'teacher' ? 'Teacher Workspace' : 'Student Dashboard'}
        </div>

        <h1 className="text-3xl font-bold tracking-tight">Meet the Class</h1>

        <p className="max-w-2xl text-muted-foreground">
          Get to know the students and teachers who are part of the NL Eats learning community.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-300">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Students</p>
            <p className="text-2xl font-bold tabular-nums">{loading ? '—' : studentCount}</p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-300">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Teachers</p>
            <p className="text-2xl font-bold tabular-nums">{loading ? '—' : teacherCount}</p>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Class directory</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {loading
                ? 'Loading class members...'
                : `${filteredMembers.length} ${filteredMembers.length === 1 ? 'person' : 'people'} found`}
            </p>
          </div>

          <MemberSearch value={search} onChange={setSearch} />
        </div>

        {!loading && !error && filteredMembers.length === 0 && members.length > 0 ? (
          <MemberGridEmptySearch />
        ) : (
          <MemberGrid
            members={filteredMembers}
            loading={loading}
            error={error}
            onRetry={() => void loadMembers()}
          />
        )}
      </section>
    </main>
  );
}
