'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Pin, Plus, RefreshCw } from 'lucide-react';
import { CommentComposer } from '../comments/comment-composer';
import { DiscussionPost } from './discussion-post';
import { getApiErrorMessage } from '../comments/comment-utils';
import type {
  ClassroomDiscussion,
  DiscussionFeedResponse,
  DiscussionSectionProps,
} from './discussion-types';

interface Cohort {
  id: string;
  name: string;
}

type DiscussionTab = 'cohort' | 'pinned';
const PAGE_SIZE = 50;

export function DiscussionsPage({ role, currentUserId }: DiscussionSectionProps) {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [cohortId, setCohortId] = useState('');
  const [cohortsLoading, setCohortsLoading] = useState(true);
  const [discussions, setDiscussions] = useState<ClassroomDiscussion[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pinnedCount, setPinnedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<DiscussionTab>('cohort');
  const [showComposer, setShowComposer] = useState(false);
  const feedKeyRef = useRef('');
  feedKeyRef.current = `${cohortId}:${tab}`;

  useEffect(() => {
    let active = true;
    async function loadCohorts() {
      setCohortsLoading(true);
      try {
        const response = await fetch('/api/cohort', { cache: 'no-store' });
        if (!response.ok) throw new Error(await getApiErrorMessage(response));
        const data = await response.json();
        const available = Array.isArray(data.cohorts) ? data.cohorts : [];
        if (!active) return;
        setCohorts(available);
        setCohortId((current) =>
          current && available.some((cohort: Cohort) => cohort.id === current)
            ? current
            : (available[0]?.id ?? '')
        );
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load your cohorts.');
      } finally {
        if (active) setCohortsLoading(false);
      }
    }
    void loadCohorts();
    return () => {
      active = false;
    };
  }, []);

  const fetchPage = useCallback(
    async (requestedPage: number, append: boolean) => {
      if (!cohortId) return;
      const requestKey = `${cohortId}:${tab}`;
      const query = new URLSearchParams({
        cohortId,
        page: String(requestedPage),
        pageSize: String(PAGE_SIZE),
        sort: 'oldest',
        pinned: tab === 'pinned' ? 'true' : 'false',
      });
      const response = await fetch(`/api/discussions?${query.toString()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(await getApiErrorMessage(response));
      const data = (await response.json()) as DiscussionFeedResponse;
      if (feedKeyRef.current !== requestKey) return;
      if (!Array.isArray(data.discussions) || !data.pagination)
        throw new Error('Unexpected discussions response.');
      setDiscussions((current) => (append ? [...current, ...data.discussions] : data.discussions));
      setPage(data.pagination.page);
      setTotal(data.pagination.total);
      setPinnedCount(data.pinnedCount ?? 0);
      setTotalPages(data.pagination.totalPages || 1);
    },
    [cohortId, tab]
  );

  const loadInitial = useCallback(async () => {
    if (!cohortId) {
      setDiscussions([]);
      setPinnedCount(0);
      setTotal(0);
      setPage(1);
      setTotalPages(1);
      setLoading(false);
      return;
    }
    const requestKey = `${cohortId}:${tab}`;
    setLoading(true);
    setError(null);
    try {
      await fetchPage(1, false);
    } catch (err) {
      if (feedKeyRef.current === requestKey) {
        setError(err instanceof Error ? err.message : 'Unable to load discussions.');
      }
    } finally {
      if (feedKeyRef.current === requestKey) setLoading(false);
    }
  }, [cohortId, fetchPage]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const selectedCohort = cohorts.find((cohort) => cohort.id === cohortId);

  async function loadMore() {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    setError(null);
    try {
      await fetchPage(page + 1, true);
    } catch (err) {
      if (feedKeyRef.current === `${cohortId}:${tab}`) {
        setError(err instanceof Error ? err.message : 'Unable to load more discussions.');
      }
    } finally {
      setLoadingMore(false);
    }
  }

  async function createDiscussion(content: string) {
    const response = await fetch('/api/discussions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cohortId, content }),
    });
    if (!response.ok) throw new Error(await getApiErrorMessage(response));
    setShowComposer(false);
    await loadInitial();
  }

  async function createReply(id: string, content: string) {
    const response = await fetch(`/api/discussions/${encodeURIComponent(id)}/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error(await getApiErrorMessage(response));
  }

  async function updateDiscussion(id: string, content: string) {
    const response = await fetch(`/api/discussions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error(await getApiErrorMessage(response));
    await loadInitial();
  }

  async function deleteDiscussion(id: string) {
    const response = await fetch(`/api/discussions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete' }),
    });
    if (!response.ok) throw new Error(await getApiErrorMessage(response));
    await loadInitial();
  }

  async function pinDiscussion(id: string, value: boolean) {
    const response = await fetch(`/api/discussions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'pin', value }),
    });
    if (!response.ok) throw new Error(await getApiErrorMessage(response));
    await loadInitial();
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Discussions</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect, ask questions, and share ideas with your cohort.
          </p>
        </div>
        {role === 'teacher' && cohorts.length > 1 && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Choose cohort
            <select
              value={cohortId}
              onChange={(event) => setCohortId(event.target.value)}
              className="min-w-52 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              {cohorts.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>
                  {cohort.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {cohortsLoading ? (
        <div className="h-24 animate-pulse rounded-xl border border-border bg-muted/40" />
      ) : cohorts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <MessageSquare className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
          <h2 className="font-semibold">No cohort assigned</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Discussions will appear here once you have been assigned to a cohort.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
            <div className="flex gap-1" role="tablist" aria-label="Discussion sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'pinned'}
                onClick={() => setTab('pinned')}
                className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium transition ${tab === 'pinned' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                <Pin className="h-4 w-4" />
                Pinned{' '}
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px]">
                  {pinnedCount}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'cohort'}
                onClick={() => setTab('cohort')}
                className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium transition ${tab === 'cohort' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                <MessageSquare className="h-4 w-4" />
                Cohort Discussions
              </button>
            </div>
            {tab === 'cohort' && (
              <button
                type="button"
                onClick={() => setShowComposer((value) => !value)}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                New discussion
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {selectedCohort?.name ?? 'Your cohort'} ·{' '}
              {tab === 'pinned' ? 'Pinned posts' : 'Community feed'}
            </span>
            <span>
              {tab === 'pinned'
                ? `${pinnedCount} pinned ${pinnedCount === 1 ? 'post' : 'posts'}`
                : `${total} discussions`}
            </span>
          </div>

          {showComposer && tab === 'cohort' && (
            <CommentComposer
              onSubmit={createDiscussion}
              label="Create a cohort discussion"
              submitLabel="Post discussion"
              itemLabel="discussion"
            />
          )}

          {loading ? (
            <div className="space-y-3" aria-label="Loading discussions">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="h-36 animate-pulse rounded-xl border border-border bg-muted/40"
                />
              ))}
            </div>
          ) : error && discussions.length === 0 ? (
            <div className="rounded-xl border border-destructive/30 p-6 text-center">
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void loadInitial()}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
            </div>
          ) : discussions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center">
              <MessageSquare className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
              <h2 className="font-semibold">
                {tab === 'pinned' ? 'Nothing pinned yet' : 'No discussions yet'}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {tab === 'pinned'
                  ? 'Your teacher’s pinned discussions will show up here.'
                  : role === 'teacher'
                    ? 'Start the conversation with your cohort.'
                    : 'Be the first to start a conversation with your cohort.'}
              </p>
              {tab === 'cohort' && (
                <button
                  type="button"
                  onClick={() => setShowComposer(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
                >
                  <Plus className="h-4 w-4" />
                  Create discussion
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {discussions.map((discussion) => (
                <DiscussionPost
                  key={discussion.id}
                  discussion={discussion}
                  currentUserId={currentUserId}
                  role={role}
                  onRefresh={loadInitial}
                  onReply={createReply}
                  onSave={updateDiscussion}
                  onDelete={deleteDiscussion}
                  onPin={pinDiscussion}
                />
              ))}
            </div>
          )}
          {error && discussions.length > 0 && (
            <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          )}
          {page < totalPages && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loadingMore ? 'animate-spin' : ''}`} />
                {loadingMore ? 'Loading...' : 'Load older discussions'}
              </button>
            </div>
          )}
          <p className="text-center text-[11px] text-muted-foreground">
            Posts are shown oldest to newest, so the newest discussions appear at the bottom.
          </p>
        </>
      )}
    </div>
  );
}
