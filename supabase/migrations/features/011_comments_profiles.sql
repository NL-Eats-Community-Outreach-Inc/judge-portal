
-- ================================================================
-- FEATURE: Comments and User Profiles
-- Description:
--   Course comments, lesson comments, user profiles,
--   and profile update limits.
-- Dependencies: public.users, public.courses, public.lessons
-- Idempotent: safe to re-run on the intended schema.
-- ================================================================

-- 1. Profile update limits
CREATE TABLE IF NOT EXISTS public.profile_update_limits (
    user_id uuid NOT NULL,
    usage_date date NOT NULL,
    update_count integer NOT NULL DEFAULT 0,

    CONSTRAINT profile_update_limits_pkey
        PRIMARY KEY (user_id, usage_date),

    CONSTRAINT profile_update_limits_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT profile_update_count_nonnegative
        CHECK (update_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_profile_update_limits_usage_date
    ON public.profile_update_limits USING btree (usage_date);


-- 2. User profiles
CREATE TABLE IF NOT EXISTS public.user_profiles (
    user_id uuid NOT NULL,
    display_name varchar NOT NULL DEFAULT 'New user',
    avatar_path text,
    bio varchar,
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT user_profiles_pkey
        PRIMARY KEY (user_id),

    CONSTRAINT user_profiles_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT user_profiles_avatar_path_owner
        CHECK (
            avatar_path IS NULL
            OR split_part(avatar_path, '/', 1) = user_id::text
        ),

    CONSTRAINT user_profiles_display_name_length
        CHECK (
            char_length(btrim(display_name::text)) >= 1
            AND char_length(btrim(display_name::text)) <= 40
        )
);


-- 3. Course comments
CREATE TABLE IF NOT EXISTS public.course_comments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL,
    user_id uuid NOT NULL,
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,

    CONSTRAINT course_comments_pkey
        PRIMARY KEY (id),

    CONSTRAINT course_comment_length
        CHECK (
            char_length(trim(content)) >= 1
            AND char_length(trim(content)) <= 2000
        )
);

CREATE INDEX IF NOT EXISTS idx_course_comments_course
    ON public.course_comments USING btree (course_id, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_course_comments_user
    ON public.course_comments USING btree (user_id);


-- 4. Lesson comments
CREATE TABLE IF NOT EXISTS public.lesson_comments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    lesson_id uuid NOT NULL,
    user_id uuid NOT NULL,
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,

    CONSTRAINT lesson_comments_pkey
        PRIMARY KEY (id),

    CONSTRAINT lesson_comment_length
        CHECK (
            char_length(trim(content)) >= 1
            AND char_length(trim(content)) <= 2000
        )
);

CREATE INDEX IF NOT EXISTS idx_lesson_comments_lesson
    ON public.lesson_comments USING btree (lesson_id, created_at DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_lesson_comments_user
    ON public.lesson_comments USING btree (user_id);


-- 5. User profile updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_user_profile_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS user_profiles_updated_at
    ON public.user_profiles;

CREATE TRIGGER user_profiles_updated_at
    BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.update_user_profile_timestamp();

-- 6. creates avatar bucket

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'avatars',
    'avatars',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;


-- 7. Enable RLS
ALTER TABLE public.profile_update_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_comments ENABLE ROW LEVEL SECURITY;


-- 8. User profile policies
DROP POLICY IF EXISTS "Authenticated users can view profiles"
    ON public.user_profiles;

CREATE POLICY "Authenticated users can view profiles"
    ON public.user_profiles
    FOR SELECT
    TO authenticated
    USING (true);


DROP POLICY IF EXISTS "Users can create their own profile"
    ON public.user_profiles;

CREATE POLICY "Users can create their own profile"
    ON public.user_profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);


DROP POLICY IF EXISTS "Users can update their own profile"
    ON public.user_profiles;

CREATE POLICY "Users can update their own profile"
    ON public.user_profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- No additional policies are created for the other three tables.
-- This preserves the current live RLS configuration.
