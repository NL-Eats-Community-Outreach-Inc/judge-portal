
-- ================================================================
-- FEATURE: Cohort Discussions
-- Description:
--   Cohort discussion posts and one-level replies.
-- Dependencies: public.users, public.cohorts
-- ================================================================

CREATE TABLE IF NOT EXISTS public.discussions (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    cohort_id uuid NOT NULL,
    parent_id uuid,
    user_id uuid NOT NULL,

    -- Snapshot of the author's role when the message was created.
    author_role text NOT NULL,

    content text NOT NULL,

    -- Soft deletion
    deleted_at timestamptz,
    deleted_by uuid,

    -- Main-post features
    is_pinned boolean NOT NULL DEFAULT false,
    is_announcement boolean NOT NULL DEFAULT false,

    created_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),
    updated_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),

    CONSTRAINT discussions_pkey
        PRIMARY KEY (id),

    CONSTRAINT discussions_cohort_fkey
        FOREIGN KEY (cohort_id)
        REFERENCES public.cohorts(id)
        ON DELETE RESTRICT,

    CONSTRAINT discussions_user_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT discussions_deleted_by_fkey
        FOREIGN KEY (deleted_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    CONSTRAINT discussions_parent_fkey
        FOREIGN KEY (parent_id)
        REFERENCES public.discussions(id)
        ON DELETE RESTRICT,

    CONSTRAINT discussions_content_length
        CHECK (char_length(trim(content)) BETWEEN 1 AND 10000),

    CONSTRAINT discussions_author_role_check
        CHECK (author_role IN ('learner', 'teacher', 'admin', 'super_admin')),

    CONSTRAINT discussions_deletion_consistency
        CHECK (
            (deleted_at IS NULL AND deleted_by IS NULL)
            OR deleted_at IS NOT NULL
        ),

    -- Replies cannot have pin or announcement status.
    CONSTRAINT discussions_reply_features_check
        CHECK (
            parent_id IS NULL
            OR (is_pinned = false AND is_announcement = false)
        )
);

-- Main discussion feed
CREATE INDEX IF NOT EXISTS idx_discussions_cohort_created
    ON public.discussions (cohort_id, created_at DESC)
    WHERE parent_id IS NULL;

-- Replies belonging to a main post
CREATE INDEX IF NOT EXISTS idx_discussions_parent_created
    ON public.discussions (parent_id, created_at ASC)
    WHERE parent_id IS NOT NULL;

-- User's messages
CREATE INDEX IF NOT EXISTS idx_discussions_user_created
    ON public.discussions (user_id, created_at DESC);

-- Pinned main discussions
CREATE INDEX IF NOT EXISTS idx_discussions_cohort_pinned
    ON public.discussions (cohort_id, created_at DESC)
    WHERE parent_id IS NULL
      AND is_pinned = true
      AND deleted_at IS NULL;

-- ================================================================
-- Enforce one-level replies and matching cohort ownership.
-- A reply must point to a main post, never another reply.
-- ================================================================

CREATE OR REPLACE FUNCTION public.validate_discussion_parent()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    parent_cohort_id uuid;
    parent_parent_id uuid;
BEGIN
    IF NEW.parent_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT cohort_id, parent_id
    INTO parent_cohort_id, parent_parent_id
    FROM public.discussions
    WHERE id = NEW.parent_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Parent discussion does not exist';
    END IF;

    IF parent_parent_id IS NOT NULL THEN
        RAISE EXCEPTION 'Replies cannot have replies';
    END IF;

    IF parent_cohort_id <> NEW.cohort_id THEN
        RAISE EXCEPTION 'Reply and parent must belong to the same cohort';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS discussions_validate_parent
    ON public.discussions;

CREATE TRIGGER discussions_validate_parent
    BEFORE INSERT OR UPDATE OF parent_id, cohort_id
    ON public.discussions
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_discussion_parent();

-- ================================================================
-- Enable RLS. API routes will handle authorization using the
-- existing server-side authentication and Drizzle conventions.
-- No policies are created here.
-- ================================================================

ALTER TABLE public.discussions ENABLE ROW LEVEL SECURITY;
