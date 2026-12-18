'use client';

import { useId, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';

interface CommentComposerProps {
  onSubmit: (content: string) => Promise<void>;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  compact?: boolean;
  submitLabel?: string;
  submittingLabel?: string;
  itemLabel?: string;
}

export function CommentComposer({
  onSubmit,
  disabled = false,
  label = 'Join the discussion',
  placeholder = 'Share a question, thought, or helpful resource...',
  compact = false,
  submitLabel = 'Post comment',
  submittingLabel = 'Posting...',
  itemLabel = 'comment',
}: CommentComposerProps) {
  const id = useId();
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
      setError(err instanceof Error ? err.message : `Unable to post ${itemLabel}.`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`space-y-3 rounded-xl border border-border bg-card ${compact ? 'p-3' : 'p-4 sm:p-5'}`}
    >
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        maxLength={2000}
        rows={compact ? 2 : 4}
        disabled={disabled || submitting}
        placeholder={placeholder}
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
          {submitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
