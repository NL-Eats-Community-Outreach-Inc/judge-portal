'use client';

import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';

interface CommentComposerProps {
  onSubmit: (content: string) => Promise<void>;
  disabled?: boolean;
}

export function CommentComposer({ onSubmit, disabled = false }: CommentComposerProps) {
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = content.trim();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed || trimmed.length > 2000 || submitting || disabled) return;

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(trimmed);
      setContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <label htmlFor="classroom-comment-content" className="block text-sm font-medium">
        Join the discussion
      </label>
      <textarea
        id="classroom-comment-content"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        maxLength={2000}
        rows={4}
        disabled={disabled || submitting}
        placeholder="Share a question, thought, or helpful resource..."
        className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs text-muted-foreground">{content.length}/2000 characters</span>
          {error && (
            <p role="alert" className="mt-1 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={disabled || submitting || !trimmed || trimmed.length > 2000}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Posting...' : 'Post comment'}
        </button>
      </div>
    </form>
  );
}
