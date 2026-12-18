'use client';

import { useState } from 'react';
import { Check, Pencil, Pin, PinOff, Trash2, X } from 'lucide-react';

interface CommentActionsProps {
  content: string;
  canEdit: boolean;
  canDelete: boolean;
  onSave: (content: string) => Promise<void>;
  onDelete: () => Promise<void>;
  canPin?: boolean;
  isPinned?: boolean;
  onPin?: (value: boolean) => Promise<void>;
  deleteConfirmation?: string;
  itemLabel?: string;
}

export function CommentActions({
  content,
  canEdit,
  canDelete,
  onSave,
  onDelete,
  canPin = false,
  isPinned = false,
  onPin,
  deleteConfirmation = 'Delete this comment?',
  itemLabel = 'comment',
}: CommentActionsProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const trimmed = draft.trim();
    if (!trimmed || trimmed.length > 2000 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(trimmed);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to update ${itemLabel}.`);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !window.confirm(deleteConfirmation)) return;
    setBusy(true);
    setError(null);
    try {
      await onDelete();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to delete ${itemLabel}.`);
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <div className="mt-3 space-y-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={2000}
          rows={3}
          aria-label="Edit comment"
          className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || !draft.trim()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {busy ? 'Saving...' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(content);
              setEditing(false);
              setError(null);
            }}
            disabled={busy}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (!canEdit && !canDelete && !canPin) return null;

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setDraft(content);
              setEditing(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
        )}
        {canPin && onPin && (
          <button
            type="button"
            onClick={() => {
              setBusy(true);
              setError(null);
              void onPin(!isPinned)
                .catch((err) =>
                  setError(err instanceof Error ? err.message : 'Unable to update pin.')
                )
                .finally(() => setBusy(false));
            }}
            disabled={busy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            {isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            {isPinned ? 'Unpin' : 'Pin'}
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-destructive hover:opacity-75 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {busy ? 'Deleting...' : 'Delete'}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
