
-- ================================================================
-- FEATURE: Cohort Management
-- Description:
--   Cohorts, cohort memberships, teacher assignments,
--   and cohort transfer requests.
-- Dependencies: public.users
-- Idempotent: safe to re-run on the intended schema.
-- ================================================================

-- 1. Cohorts
CREATE TABLE IF NOT EXISTS public.cohorts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name text NOT NULL,
    description text,
    day_of_week smallint NOT NULL,
    start_time time NOT NULL,
    timezone text NOT NULL DEFAULT 'America/St_Johns',
    start_date date NOT NULL,
    end_date date NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    created_by uuid,
    created_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),
    updated_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),

    CONSTRAINT cohorts_pkey
        PRIMARY KEY (id),

    CONSTRAINT cohorts_name_key
        UNIQUE (name),

    CONSTRAINT cohorts_created_by_fkey
        FOREIGN KEY (created_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    CONSTRAINT cohorts_day_of_week_check
        CHECK (day_of_week >= 0 AND day_of_week <= 6),

    CONSTRAINT cohorts_status_check
        CHECK (
            status = ANY (
                ARRAY['draft', 'active', 'completed', 'archived']::text[]
            )
        ),

    CONSTRAINT cohorts_valid_dates
        CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_cohorts_dates
    ON public.cohorts USING btree (start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_cohorts_status
    ON public.cohorts USING btree (status);


-- 2. Cohort memberships
CREATE TABLE IF NOT EXISTS public.cohort_memberships (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    cohort_id uuid NOT NULL,
    user_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'active',
    assignment_source text NOT NULL DEFAULT 'admin',
    assigned_by uuid,
    joined_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),
    ended_at timestamptz,
    created_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),
    updated_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),

    CONSTRAINT cohort_memberships_pkey
        PRIMARY KEY (id),

    CONSTRAINT cohort_memberships_cohort_id_fkey
        FOREIGN KEY (cohort_id)
        REFERENCES public.cohorts(id)
        ON DELETE RESTRICT,

    CONSTRAINT cohort_memberships_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT cohort_memberships_assigned_by_fkey
        FOREIGN KEY (assigned_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    CONSTRAINT cohort_memberships_status_check
        CHECK (
            status = ANY (
                ARRAY['active', 'completed', 'withdrawn', 'transferred']::text[]
            )
        ),

    CONSTRAINT cohort_memberships_assignment_source_check
        CHECK (
            assignment_source = ANY (
                ARRAY['application', 'admin', 'transfer', 'import']::text[]
            )
        ),

    CONSTRAINT cohort_memberships_end_after_join
        CHECK (ended_at IS NULL OR ended_at >= joined_at)
);

CREATE INDEX IF NOT EXISTS idx_cohort_memberships_cohort
    ON public.cohort_memberships USING btree (cohort_id);

CREATE INDEX IF NOT EXISTS idx_cohort_memberships_user
    ON public.cohort_memberships USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_cohort_memberships_status
    ON public.cohort_memberships USING btree (status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cohort_memberships_one_active
    ON public.cohort_memberships USING btree (user_id)
    WHERE status = 'active';


-- 3. Cohort teachers
CREATE TABLE IF NOT EXISTS public.cohort_teachers (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    cohort_id uuid NOT NULL,
    teacher_id uuid NOT NULL,
    assigned_by uuid,
    created_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),

    CONSTRAINT cohort_teachers_pkey
        PRIMARY KEY (id),

    CONSTRAINT cohort_teachers_cohort_id_fkey
        FOREIGN KEY (cohort_id)
        REFERENCES public.cohorts(id)
        ON DELETE CASCADE,

    CONSTRAINT cohort_teachers_teacher_id_fkey
        FOREIGN KEY (teacher_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT cohort_teachers_assigned_by_fkey
        FOREIGN KEY (assigned_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    CONSTRAINT cohort_teachers_unique
        UNIQUE (cohort_id, teacher_id)
);

CREATE INDEX IF NOT EXISTS idx_cohort_teachers_cohort
    ON public.cohort_teachers USING btree (cohort_id);

CREATE INDEX IF NOT EXISTS idx_cohort_teachers_teacher
    ON public.cohort_teachers USING btree (teacher_id);


-- 4. Cohort transfer requests
CREATE TABLE IF NOT EXISTS public.cohort_transfer_requests (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    from_cohort_id uuid NOT NULL,
    to_cohort_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    reason text,
    admin_note text,
    reviewed_by uuid,
    requested_at timestamptz NOT NULL
        DEFAULT timezone('utc'::text, now()),
    reviewed_at timestamptz,

    CONSTRAINT cohort_transfer_requests_pkey
        PRIMARY KEY (id),

    CONSTRAINT cohort_transfer_requests_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT cohort_transfer_requests_from_cohort_id_fkey
        FOREIGN KEY (from_cohort_id)
        REFERENCES public.cohorts(id)
        ON DELETE RESTRICT,

    CONSTRAINT cohort_transfer_requests_to_cohort_id_fkey
        FOREIGN KEY (to_cohort_id)
        REFERENCES public.cohorts(id)
        ON DELETE RESTRICT,

    CONSTRAINT cohort_transfer_requests_reviewed_by_fkey
        FOREIGN KEY (reviewed_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL,

    CONSTRAINT cohort_transfer_requests_status_check
        CHECK (
            status = ANY (
                ARRAY['pending', 'approved', 'rejected', 'cancelled']::text[]
            )
        ),

    CONSTRAINT cohort_transfer_different_cohorts
        CHECK (from_cohort_id <> to_cohort_id),

    CONSTRAINT cohort_transfer_review_consistency
        CHECK (
            (status = 'pending' AND reviewed_at IS NULL)
            OR status <> 'pending'
        )
);

CREATE INDEX IF NOT EXISTS idx_cohort_transfer_destination
    ON public.cohort_transfer_requests USING btree (to_cohort_id);

CREATE INDEX IF NOT EXISTS idx_cohort_transfer_user
    ON public.cohort_transfer_requests USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_cohort_transfer_status
    ON public.cohort_transfer_requests USING btree (status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cohort_transfer_one_pending
    ON public.cohort_transfer_requests USING btree (user_id)
    WHERE status = 'pending';


-- 5. Enable RLS
ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohort_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohort_teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohort_transfer_requests ENABLE ROW LEVEL SECURITY;

-- No policies are created here.
-- This preserves the current live RLS configuration.
