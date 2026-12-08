'use client';

import Image from 'next/image';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, GraduationCap, Pencil, AlertCircle } from 'lucide-react';
import { PortableText } from '@portabletext/react';
import type { PortableTextBlock } from '@portabletext/types';
import LessonVideoPlayer from '@/app/classroom/components/shared/LessonVideoPlayer';
import FileBlockViewer from '@/app/classroom/components/shared/FileBlockViewer';
import { CommentSection } from '@/app/classroom/components/shared/comments/comment-section';

type LessonContentBlock = {
  _key: string;
  _type: string;
  content?: PortableTextBlock[];
  title?: string;
  description?: string;
  alt?: string;
  caption?: string;
  thumbnailUrl?: string | null;
  image?: { asset?: { url?: string } | null } | null;
  file?: {
    asset?: {
      url?: string;
      originalFilename?: string;
      mimeType?: string;
      size?: number;
    } | null;
  } | null;
};

type LessonResponse = {
  lesson: {
    id: string;
    title: string;
    description: string | null;
    slug: string;
    sanityDocumentId: string | null;
  };
  content: {
    _id: string;
    title?: string;
    contentBlocks?: LessonContentBlock[];
  };
  error_message?: string;
  error?: string;
};

type LessonPageProps = {
  params: Promise<{ courseSlug: string; moduleSlug: string; lessonSlug: string }>;
};

export default function TeacherLessonViewerPage({ params }: LessonPageProps) {
  const { courseSlug, moduleSlug, lessonSlug } = use(params);
  const [data, setData] = useState<LessonResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadLesson() {
      try {
        setLoading(true);
        setError(null);
        const query = new URLSearchParams({ courseSlug, moduleSlug });
        const response = await fetch(
          `/api/teacher/lessons/${encodeURIComponent(lessonSlug)}?${query.toString()}`,
          { cache: 'no-store', signal: controller.signal }
        );
        const result = (await response.json()) as LessonResponse;
        if (!response.ok) {
          throw new Error(result.error_message || result.error || 'Unable to load this lesson.');
        }
        setData(result);
      } catch (cause) {
        if (cause instanceof Error && cause.name === 'AbortError') return;
        setError(cause instanceof Error ? cause.message : 'Unable to load this lesson.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadLesson();
    return () => controller.abort();
  }, [courseSlug, moduleSlug, lessonSlug]);

  const courseHref = `/classroom/teacher/courses/${encodeURIComponent(courseSlug)}/view`;
  const editHref = `/classroom/teacher/courses/${encodeURIComponent(courseSlug)}/module/${encodeURIComponent(moduleSlug)}/lessons/${encodeURIComponent(lessonSlug)}/edit`;

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-5xl p-6 sm:p-8">
        <p className="text-sm text-muted-foreground">Loading lesson...</p>
      </main>
    );
  }

  if (error || !data?.lesson || !data.content) {
    return (
      <main className="mx-auto w-full max-w-5xl space-y-4 p-6 sm:p-8">
        <Link
          href={courseHref}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to course
        </Link>
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />
          <div>
            <h1 className="font-semibold">Unable to load lesson</h1>
            <p role="alert" className="mt-1 text-sm text-destructive">
              {error || 'Lesson content was not found.'}
            </p>
          </div>
        </div>
      </main>
    );
  }

  const blocks = data.content.contentBlocks ?? [];

  return (
    <main className="mx-auto w-full max-w-5xl space-y-7 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={courseHref}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to course
        </Link>
        <Link
          href={editHref}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium transition hover:bg-muted"
        >
          <Pencil className="h-4 w-4" /> Edit lesson
        </Link>
      </div>

      <header className="space-y-3 border-b border-border pb-6">
        <div className="flex items-center gap-2 text-sm font-medium text-primary">
          <GraduationCap className="h-5 w-5" /> Teacher classroom
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {data.content.title || data.lesson.title}
        </h1>
        {data.lesson.description && (
          <p className="max-w-3xl leading-relaxed text-muted-foreground">
            {data.lesson.description}
          </p>
        )}
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium">
          <BookOpen className="h-4 w-4" /> Lesson content
        </span>
      </header>

      <section className="space-y-6">
        {blocks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            This lesson does not have any content yet.
          </p>
        ) : (
          blocks.map((block) => {
            if (block._type === 'textBlock') {
              return (
                <article
                  key={block._key}
                  className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
                >
                  <div className="prose prose-neutral max-w-none break-words dark:prose-invert prose-headings:tracking-tight prose-a:text-primary prose-img:rounded-xl">
                    <PortableText value={block.content ?? []} />
                  </div>
                </article>
              );
            }

            if (block._type === 'videoBlock') {
              return (
                <section key={block._key} className="space-y-3">
                  {(block.title || block.description) && (
                    <div className="space-y-1">
                      {block.title && <h2 className="text-xl font-semibold">{block.title}</h2>}
                      {block.description && (
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {block.description}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="overflow-hidden rounded-2xl border border-border bg-black shadow-sm">
                    <LessonVideoPlayer
                      lessonId={data.lesson.id}
                      blockKey={block._key}
                      thumbnailUrl={block.thumbnailUrl ?? null}
                    />
                  </div>
                </section>
              );
            }

            if (block._type === 'imageBlock') {
              const imageUrl = block.image?.asset?.url;
              if (!imageUrl) return null;
              return (
                <figure key={block._key} className="space-y-2">
                  <Image
                    src={imageUrl}
                    alt={block.alt ?? ''}
                    width={1200}
                    height={675}
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 1200px"
                    className="h-auto w-full rounded-2xl border border-border object-contain"
                  />
                  {block.caption && (
                    <figcaption className="text-sm text-muted-foreground">
                      {block.caption}
                    </figcaption>
                  )}
                </figure>
              );
            }

            if (block._type === 'fileBlock') {
              const file = block.file?.asset;
              if (!file?.url) return null;
              return (
                <FileBlockViewer
                  key={block._key}
                  fileUrl={file.url}
                  title={block.title || 'Lesson attachment'}
                  description={block.description}
                  originalFilename={file.originalFilename}
                  mimeType={file.mimeType}
                />
              );
            }

            return null;
          })
        )}
      </section>

      <CommentSection
        type="lesson"
        courseSlug={courseSlug}
        moduleSlug={moduleSlug}
        lessonSlug={data.lesson.slug}
        viewerRole="teacher"
      />

      <footer className="border-t border-border pt-5">
        <Link
          href={courseHref}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to course
        </Link>
      </footer>
    </main>
  );
}
