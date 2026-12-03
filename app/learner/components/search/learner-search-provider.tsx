'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { BookOpen, X, ArrowRight } from 'lucide-react';
import { LearnerSearchInput } from './learner-search-input';

export type LearnerSearchCourse = {
  id: string;
  title: string;
  description: string | null;
  href: string;
  modules: number;
  lessons: number;
  completedLessons: number;
  totalLessons: number;
  status: 'in-progress' | 'not-started' | 'completed';
};

interface LearnerSearchContextValue {
  query: string;
  setQuery: (value: string) => void;
  isSearchOpen: boolean;
  openSearch: () => void;
  closeSearch: () => void;
  searchCourses: LearnerSearchCourse[];
  isLoadingCourses: boolean;
  searchError: string | null;
  retrySearch: () => void;
}

const LearnerSearchContext = createContext<LearnerSearchContextValue | null>(null);

interface LearnerSearchProviderProps {
  children: React.ReactNode;
}

export function LearnerSearchProvider({ children }: LearnerSearchProviderProps) {
  const [query, setQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchCourses, setSearchCourses] = useState<LearnerSearchCourse[]>([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasLoadedCourses, setHasLoadedCourses] = useState(false);
  const loadPromiseRef = useRef<Promise<void> | null>(null);

  // The search provider owns its catalogue so search also works when a learner
  // opens a course or lesson directly without first visiting the dashboard.
  const loadSearchCourses = useCallback(
    async (force = false) => {
      if (hasLoadedCourses && !force) return;

      // Reuse an in-flight request if the search is opened more than once.
      if (loadPromiseRef.current) {
        await loadPromiseRef.current;
        return;
      }

      const request = (async () => {
        setIsLoadingCourses(true);
        setSearchError(null);

        try {
          const [coursesResponse, progressResponse] = await Promise.all([
            fetch('/api/learner/catalog'),
            fetch('/api/learner/progress'),
          ]);

          const [coursesData, progressData] = await Promise.all([
            coursesResponse.json(),
            progressResponse.json(),
          ]);

          if (!coursesResponse.ok) {
            throw new Error(coursesData.error_message || 'Failed to load courses');
          }

          if (!progressResponse.ok) {
            throw new Error(progressData.error_message || 'Failed to load lesson progress');
          }

          if (!Array.isArray(coursesData) || !Array.isArray(progressData)) {
            throw new Error('Unexpected search data response');
          }

          const completedLessonIds = new Set<string>(
            progressData
              .filter((item: { lessonId?: string; completed?: boolean }) => item.completed)
              .map((item: { lessonId?: string }) => item.lessonId)
              .filter((lessonId: string | undefined): lessonId is string => Boolean(lessonId))
          );

          const mappedCourses: LearnerSearchCourse[] = coursesData.map((detail) => {
            const modules = Array.isArray(detail.modules) ? detail.modules : [];
            const lessons = Array.isArray(detail.lessons) ? detail.lessons : [];
            const totalLessons = lessons.length;
            const completedLessons = lessons.filter((lesson: { id: string }) =>
              completedLessonIds.has(lesson.id)
            ).length;

            let status: LearnerSearchCourse['status'] = 'not-started';

            if (totalLessons > 0 && completedLessons === totalLessons) {
              status = 'completed';
            } else if (completedLessons > 0) {
              status = 'in-progress';
            }

            return {
              id: detail.course.id,
              title: detail.course.title,
              description: detail.course.description,
              href: `/learner/courses/${detail.course.slug}`,
              modules: modules.length,
              lessons: totalLessons,
              completedLessons,
              totalLessons,
              status,
            };
          });

          setSearchCourses(mappedCourses);
          setHasLoadedCourses(true);
        } catch (error) {
          console.error('Failed to load learner search catalogue:', error);
          setSearchError(error instanceof Error ? error.message : 'Unable to load courses');
        } finally {
          setIsLoadingCourses(false);
          loadPromiseRef.current = null;
        }
      })();

      loadPromiseRef.current = request;
      await request;
    },
    [hasLoadedCourses]
  );

  const openSearch = useCallback(() => {
    setIsSearchOpen(true);
    void loadSearchCourses();
  }, [loadSearchCourses]);

  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    setQuery('');
  }, []);

  const retrySearch = useCallback(() => {
    setHasLoadedCourses(false);
    setSearchError(null);
    void loadSearchCourses(true);
  }, [loadSearchCourses]);

  // Filter the shared course catalogue using the current query.
  const filteredCourses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) return [];

    return searchCourses.filter((course) => {
      return (
        course.title.toLowerCase().includes(normalizedQuery) ||
        course.description?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [searchCourses, query]);

  // Allow Escape to close the mobile search overlay.
  useEffect(() => {
    if (!isSearchOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeSearch();
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchOpen, closeSearch]);

  const value = useMemo(
    () => ({
      query,
      setQuery,
      isSearchOpen,
      openSearch,
      closeSearch,
      searchCourses,
      isLoadingCourses,
      searchError,
      retrySearch,
    }),
    [
      query,
      isSearchOpen,
      openSearch,
      closeSearch,
      searchCourses,
      isLoadingCourses,
      searchError,
      retrySearch,
    ]
  );

  return (
    <LearnerSearchContext.Provider value={value}>
      {children}

      {/* Mobile search overlay */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-background md:hidden">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="learner-search-title"
            className="flex min-h-full flex-col p-4"
          >
            {/* Search header */}
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 id="learner-search-title" className="text-xl font-semibold">
                  Search
                </h2>

                <p className="mt-1 text-sm text-muted-foreground">Find courses in My Learning.</p>
              </div>

              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
                className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search input */}
            <LearnerSearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search courses..."
              className="w-full"
              autoFocus
            />

            {/* Search results */}
            <div className="mt-6 flex-1">
              {isLoadingCourses ? (
                <div className="py-10 text-center">
                  <BookOpen className="mx-auto mb-3 h-9 w-9 animate-pulse text-muted-foreground/60" />
                  <p className="font-medium">Loading courses...</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Getting your course catalogue ready.
                  </p>
                </div>
              ) : searchError ? (
                <div className="py-10 text-center">
                  <p role="alert" className="font-medium text-destructive">
                    Unable to load courses
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{searchError}</p>
                  <button
                    type="button"
                    onClick={retrySearch}
                    className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                  >
                    Try again
                  </button>
                </div>
              ) : !query.trim() ? (
                <div className="py-10 text-center">
                  <BookOpen className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" />

                  <p className="font-medium">Find your next learning opportunity</p>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Start typing to search available courses.
                  </p>
                </div>
              ) : filteredCourses.length === 0 ? (
                <div className="py-10 text-center">
                  <BookOpen className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" />

                  <p className="font-medium">No matching courses</p>

                  <p className="mt-1 text-sm text-muted-foreground">
                    Try a different course title or keyword.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Courses
                    </h3>

                    <span className="text-xs text-muted-foreground">
                      {filteredCourses.length} {filteredCourses.length === 1 ? 'result' : 'results'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {filteredCourses.map((course) => {
                      const percentage =
                        course.totalLessons > 0
                          ? Math.round((course.completedLessons / course.totalLessons) * 100)
                          : 0;

                      const statusLabel = {
                        'in-progress': 'In progress',
                        'not-started': 'Not started',
                        completed: 'Completed',
                      }[course.status];

                      return (
                        <Link
                          key={course.id}
                          href={course.href}
                          onClick={closeSearch}
                          className="group block rounded-xl border border-border bg-card p-4 transition hover:border-violet-500/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-300">
                              <BookOpen className="h-5 w-5" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <h4 className="font-semibold leading-snug group-hover:text-primary">
                                {course.title}
                              </h4>

                              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                                {course.description ||
                                  'Explore this course and its learning materials.'}
                              </p>

                              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <span>
                                  {course.modules} {course.modules === 1 ? 'module' : 'modules'}
                                </span>

                                <span>
                                  {course.lessons} {course.lessons === 1 ? 'lesson' : 'lessons'}
                                </span>
                              </div>
                            </div>

                            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
                          </div>

                          <div className="mt-4">
                            <div className="mb-2 flex items-center justify-between text-xs">
                              <span
                                className={
                                  course.status === 'completed'
                                    ? 'font-medium text-muted-foreground'
                                    : course.status === 'in-progress'
                                      ? 'font-medium text-violet-600 dark:text-violet-300'
                                      : 'text-muted-foreground'
                                }
                              >
                                {statusLabel}
                              </span>

                              {course.totalLessons > 0 && (
                                <span className="text-muted-foreground">{percentage}%</span>
                              )}
                            </div>

                            {course.totalLessons > 0 && (
                              <div
                                className="h-1.5 overflow-hidden rounded-full bg-muted"
                                role="progressbar"
                                aria-label={`${course.title} completion`}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={percentage}
                              >
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    course.status === 'completed'
                                      ? 'bg-muted-foreground/60'
                                      : 'bg-violet-500'
                                  }`}
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </LearnerSearchContext.Provider>
  );
}

/**
 * Access the shared learner search state and controls.
 */
export function useLearnerSearch() {
  const context = useContext(LearnerSearchContext);

  if (!context) {
    throw new Error('useLearnerSearch must be used within LearnerSearchProvider');
  }

  return context;
}
