import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  unique,
  uniqueIndex,
  check,
  index,
  pgEnum,
  primaryKey,
  boolean,
  varchar,
  date,
  time,
  AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const eventStatusEnum = pgEnum('event_status', ['setup', 'open', 'active', 'completed']);
export const userRoleEnum = pgEnum('user_role', [
  'admin',
  'judge',
  'participant',
  'super_admin',
  'learner',
  'teacher',
]);
export const criteriaCategoryEnum = pgEnum('criteria_category', ['technical', 'business']);
export const teamAwardTypeEnum = pgEnum('team_award_type', ['technical', 'business', 'both']);
export const invitationRoleEnum = pgEnum('invitation_role', [
  'judge',
  'participant',
  'admin',
  'learner',
  'teacher',
]);
export const invitationStatusEnum = pgEnum('invitation_status', [
  'pending',
  'accepted',
  'revoked',
  'expired',
]);

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    logoUrl: text('logo_url'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    slugIdx: index('idx_organizations_slug').on(table.slug),
  })
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    description: text('description'),
    status: eventStatusEnum('status').notNull().default('setup'),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    maxTeamSize: integer('max_team_size'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    organizationIdx: index('idx_events_organization').on(table.organizationId),
  })
);

export const courses = pgTable('courses', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),

  createdAt: timestamp('created_at', {
    withTimezone: true,
    mode: 'string',
  })
    .default(sql`timezone('utc'::text, now())`)
    .notNull(),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
    mode: 'string',
  })
    .default(sql`timezone('utc'::text, now())`)
    .notNull()
    .$onUpdate(() => sql`timezone('utc'::text, now())`),
  slug: text('slug').notNull().unique(),
});

export const modules = pgTable(
  'modules',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    courseId: uuid('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),

    title: text('title').notNull(),
    description: text('description'),
    order: integer('order').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    slug: text('slug').notNull(),
  },
  (table) => ({
    courseIdx: index('idx_modules_course').on(table.courseId),
  })
);

export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    moduleId: uuid('module_id')
      .references(() => modules.id, { onDelete: 'cascade' })
      .notNull(),

    sanityDocumentId: text('sanityDocumentId').notNull(),

    title: text('title').notNull(),
    description: text('description'),
    order: integer('order').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    slug: text('slug').notNull(),
  },
  (table) => ({
    moduleIdx: index('idx_lessons_module').on(table.moduleId),
  })
);

export const learnerProgress = pgTable(
  'learner_progress',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    lessonId: uuid('lesson_id')
      .references(() => lessons.id, { onDelete: 'cascade' })
      .notNull(),

    completed: boolean('completed').notNull().default(false),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    uniqueUserLesson: unique().on(table.userId, table.lessonId),
  })
);

export const courseComments = pgTable(
  'course_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    courseId: uuid('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    content: text('content').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),

    deletedAt: timestamp('deleted_at', {
      withTimezone: true,
      mode: 'string',
    }),
  },
  (table) => ({
    courseIdx: index('idx_course_comments_course')
      .on(table.courseId, table.createdAt)
      .where(sql`${table.deletedAt} IS NULL`),

    userIdx: index('idx_course_comments_user').on(table.userId),

    checkLength: check(
      'course_comment_length',
      sql`char_length(trim(${table.content})) BETWEEN 1 AND 2000`
    ),
  })
);

export const lessonComments = pgTable(
  'lesson_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    lessonId: uuid('lesson_id')
      .references(() => lessons.id, { onDelete: 'cascade' })
      .notNull(),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    content: text('content').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),

    deletedAt: timestamp('deleted_at', {
      withTimezone: true,
      mode: 'string',
    }),
  },
  (table) => ({
    lessonIdx: index('idx_lesson_comments_lesson')
      .on(table.lessonId, table.createdAt)
      .where(sql`${table.deletedAt} IS NULL`),

    userIdx: index('idx_lesson_comments_user').on(table.userId),

    checkLength: check(
      'lesson_comment_length',
      sql`char_length(trim(${table.content})) BETWEEN 1 AND 2000`
    ),
  })
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    role: userRoleEnum('role').notNull().default('judge'),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    organizationIdx: index('idx_users_organization').on(table.organizationId),
  })
);

export const userProfiles = pgTable('user_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),

  displayName: varchar('display_name', { length: 40 }).notNull().default('New user'),

  avatarPath: text('avatar_path'),

  bio: varchar('bio', { length: 160 }),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
    mode: 'string',
  })
    .default(sql`timezone('utc'::text, now())`)
    .notNull()
    .$onUpdate(() => sql`timezone('utc'::text, now())`),
});

export type UserProfile = typeof userProfiles.$inferSelect;
export type NewUserProfile = typeof userProfiles.$inferInsert;

export const profileUpdateLimits = pgTable(
  'profile_update_limits',
  {
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    usageDate: date('usage_date').notNull(),

    updateCount: integer('update_count').notNull().default(0),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.usageDate] }),
    usageDateIdx: index('idx_profile_update_limits_usage_date').on(table.usageDate),
  })
);

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    role: userRoleEnum('role').notNull(),

    grantedBy: uuid('granted_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    grantedSource: text('granted_source').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.role] }),
    userIdx: index('idx_user_roles_user').on(table.userId),
  })
);

export const teams = pgTable(
  'teams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description'),
    demoUrl: text('demo_url'),
    repoUrl: text('repo_url'),
    presentationOrder: integer('presentation_order').notNull(),
    awardType: teamAwardTypeEnum('award_type').default('both').notNull(),
    joinCode: text('join_code').unique(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    uniqueEventOrder: unique().on(table.eventId, table.presentationOrder),
    uniqueEventName: unique().on(table.eventId, table.name),
    eventOrderIdx: index('idx_teams_event_order').on(table.eventId, table.presentationOrder),
    joinCodeIdx: index('idx_teams_join_code').on(table.joinCode),
    awardTypeIdx: index('idx_teams_award_type').on(table.awardType),
  })
);

export const criteria = pgTable(
  'criteria',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description'),
    minScore: integer('min_score').default(1).notNull(),
    maxScore: integer('max_score').default(10).notNull(),
    displayOrder: integer('display_order').notNull(),
    weight: integer('weight').default(20).notNull(),
    category: criteriaCategoryEnum('category').default('technical').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    uniqueEventOrder: unique().on(table.eventId, table.displayOrder),
    uniqueEventName: unique().on(table.eventId, table.name),
    checkScoreRange: check('check_score_range', sql`${table.minScore} < ${table.maxScore}`),
    checkWeightRange: check(
      'check_weight_range',
      sql`${table.weight} >= 0 AND ${table.weight} <= 100`
    ),
    eventOrderIdx: index('idx_criteria_event_order').on(table.eventId, table.displayOrder),
    categoryIdx: index('idx_criteria_category').on(table.category),
  })
);

export const eventJudges = pgTable(
  'event_judges',
  {
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    judgeId: uuid('judge_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    assignedAt: timestamp('assigned_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.eventId, table.judgeId] }),
    eventIdx: index('idx_event_judges_event').on(table.eventId),
    judgeIdx: index('idx_event_judges_judge').on(table.judgeId),
  })
);

export const scores = pgTable(
  'scores',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    judgeId: uuid('judge_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: uuid('team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    criterionId: uuid('criterion_id')
      .references(() => criteria.id, { onDelete: 'cascade' })
      .notNull(),
    score: integer('score').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    uniqueJudgeTeamCriterion: unique().on(table.judgeId, table.teamId, table.criterionId),
    eventJudgeTeamIdx: index('idx_scores_event_judge_team').on(
      table.eventId,
      table.judgeId,
      table.teamId
    ),
    eventTeamCriterionIdx: index('idx_scores_event_team_criterion').on(
      table.eventId,
      table.teamId,
      table.criterionId
    ),
    judgeEventIdx: index('idx_scores_judge_event').on(table.judgeId, table.eventId),
  })
);

export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    token: text('token').notNull().unique(),
    email: text('email').notNull(),
    roles: invitationRoleEnum('roles').array().notNull(),
    status: invitationStatusEnum('status').default('pending').notNull(),
    customMessage: text('custom_message'),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true, mode: 'string' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    tokenIdx: index('idx_invitations_token').on(table.token),
    emailIdx: index('idx_invitations_email').on(table.email),
    statusIdx: index('idx_invitations_status').on(table.status),
    createdByIdx: index('idx_invitations_created_by').on(table.createdBy),
    organizationIdx: index('idx_invitations_organization').on(table.organizationId),
  })
);

export const eventParticipants = pgTable(
  'event_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    participantId: uuid('participant_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    registeredAt: timestamp('registered_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    uniqueEventParticipant: unique().on(table.eventId, table.participantId),
    eventIdx: index('idx_event_participants_event').on(table.eventId),
    participantIdx: index('idx_event_participants_participant').on(table.participantId),
  })
);

export const teamMembers = pgTable(
  'team_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    teamId: uuid('team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    participantId: uuid('participant_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    isCreator: boolean('is_creator').default(false).notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    uniqueTeamMember: unique().on(table.teamId, table.participantId),
    teamIdx: index('idx_team_members_team').on(table.teamId),
    participantIdx: index('idx_team_members_participant').on(table.participantId),
  })
);

export const organizationMembers = pgTable(
  'organization_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'string' })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    uniqueOrgUser: unique().on(table.organizationId, table.userId),
    orgIdx: index('idx_org_members_organization').on(table.organizationId),
    userIdx: index('idx_org_members_user').on(table.userId),
  })
);

export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),

    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),

    submissionText: text('submission_text').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    uniqueEventTeam: unique().on(table.eventId, table.teamId),
  })
);

export const submissionAiScores = pgTable(
  'submission_ai_scores',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    submissionId: uuid('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),

    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),

    score: numeric('score').notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    uniqueSubmission: uniqueIndex('submission_ai_scores_submission_unique').on(table.submissionId),
    eventIdx: index('idx_submission_ai_scores_event').on(table.eventId),
    checkScoreRange: check(
      'check_submission_ai_scores_score_range',
      sql`${table.score} >= 0 AND ${table.score} <= 100`
    ),
  })
);

export const cohorts = pgTable(
  'cohorts',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    name: text('name').notNull().unique(),
    description: text('description'),

    // 0 = Sunday, 6 = Saturday
    dayOfWeek: integer('day_of_week').notNull(),
    startTime: time('start_time').notNull(),
    timezone: text('timezone').notNull().default('America/St_Johns'),

    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),

    status: text('status').notNull().default('draft'),

    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    statusIdx: index('idx_cohorts_status').on(table.status),
    datesIdx: index('idx_cohorts_dates').on(table.startDate, table.endDate),

    dayOfWeekCheck: check('cohorts_day_of_week_check', sql`${table.dayOfWeek} BETWEEN 0 AND 6`),

    statusCheck: check(
      'cohorts_status_check',
      sql`${table.status} IN ('draft', 'active', 'completed', 'archived')`
    ),

    dateCheck: check('cohorts_date_check', sql`${table.endDate} >= ${table.startDate}`),
  })
);

export const cohortMemberships = pgTable(
  'cohort_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    cohortId: uuid('cohort_id')
      .references(() => cohorts.id, { onDelete: 'restrict' })
      .notNull(),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    status: text('status').notNull().default('active'),

    assignmentSource: text('assignment_source').notNull().default('admin'),

    assignedBy: uuid('assigned_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    joinedAt: timestamp('joined_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    endedAt: timestamp('ended_at', {
      withTimezone: true,
      mode: 'string',
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    cohortIdx: index('idx_cohort_memberships_cohort').on(table.cohortId),
    userIdx: index('idx_cohort_memberships_user').on(table.userId),
    statusIdx: index('idx_cohort_memberships_status').on(table.status),

    // A learner can only have one active cohort membership.
    oneActiveMembership: uniqueIndex('idx_cohort_memberships_one_active')
      .on(table.userId)
      .where(sql`${table.status} = 'active'`),

    statusCheck: check(
      'cohort_memberships_status_check',
      sql`${table.status} IN ('active', 'completed', 'withdrawn', 'transferred')`
    ),

    sourceCheck: check(
      'cohort_memberships_source_check',
      sql`${table.assignmentSource} IN ('application', 'admin', 'transfer', 'import')`
    ),

    dateCheck: check(
      'cohort_memberships_date_check',
      sql`${table.endedAt} IS NULL OR ${table.endedAt} >= ${table.joinedAt}`
    ),
  })
);

export const cohortTeachers = pgTable(
  'cohort_teachers',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    cohortId: uuid('cohort_id')
      .references(() => cohorts.id, { onDelete: 'cascade' })
      .notNull(),

    teacherId: uuid('teacher_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    assignedBy: uuid('assigned_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),
  },
  (table) => ({
    uniqueAssignment: unique().on(table.cohortId, table.teacherId),

    cohortIdx: index('idx_cohort_teachers_cohort').on(table.cohortId),
    teacherIdx: index('idx_cohort_teachers_teacher').on(table.teacherId),
  })
);

export const cohortTransferRequests = pgTable(
  'cohort_transfer_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    fromCohortId: uuid('from_cohort_id')
      .references(() => cohorts.id, { onDelete: 'restrict' })
      .notNull(),

    toCohortId: uuid('to_cohort_id')
      .references(() => cohorts.id, { onDelete: 'restrict' })
      .notNull(),

    status: text('status').notNull().default('pending'),

    reason: text('reason'),
    adminNote: text('admin_note'),

    reviewedBy: uuid('reviewed_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    requestedAt: timestamp('requested_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
      mode: 'string',
    }),
  },
  (table) => ({
    userIdx: index('idx_cohort_transfer_requests_user').on(table.userId),
    fromCohortIdx: index('idx_cohort_transfer_requests_from').on(table.fromCohortId),
    toCohortIdx: index('idx_cohort_transfer_requests_to').on(table.toCohortId),
    statusIdx: index('idx_cohort_transfer_requests_status').on(table.status),

    // Only one pending transfer request per learner.
    onePendingRequest: uniqueIndex('idx_cohort_transfer_requests_one_pending')
      .on(table.userId)
      .where(sql`${table.status} = 'pending'`),

    differentCohortsCheck: check(
      'cohort_transfer_requests_different_cohorts',
      sql`${table.fromCohortId} <> ${table.toCohortId}`
    ),

    statusCheck: check(
      'cohort_transfer_requests_status_check',
      sql`${table.status} IN ('pending', 'approved', 'rejected', 'cancelled')`
    ),

    pendingReviewCheck: check(
      'cohort_transfer_requests_pending_review_check',
      sql`${table.status} <> 'pending' OR ${table.reviewedAt} IS NULL`
    ),
  })
);

export const discussions = pgTable(
  'discussions',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    cohortId: uuid('cohort_id')
      .references(() => cohorts.id, { onDelete: 'restrict' })
      .notNull(),

    // NULL = main post; otherwise references the main post.
    parentId: uuid('parent_id').references((): AnyPgColumn => discussions.id, {
      onDelete: 'restrict',
    }),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    authorRole: text('author_role').notNull(),

    content: text('content').notNull(),

    deletedAt: timestamp('deleted_at', {
      withTimezone: true,
      mode: 'string',
    }),

    deletedBy: uuid('deleted_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    isPinned: boolean('is_pinned').notNull().default(false),

    isAnnouncement: boolean('is_announcement').notNull().default(false),

    createdAt: timestamp('created_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
      mode: 'string',
    })
      .default(sql`timezone('utc'::text, now())`)
      .notNull()
      .$onUpdate(() => sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    cohortFeedIdx: index('idx_discussions_cohort_created')
      .on(table.cohortId, table.createdAt)
      .where(sql`${table.parentId} IS NULL`),

    parentIdx: index('idx_discussions_parent_created')
      .on(table.parentId, table.createdAt)
      .where(sql`${table.parentId} IS NOT NULL`),

    userIdx: index('idx_discussions_user_created').on(table.userId, table.createdAt),

    pinnedIdx: index('idx_discussions_cohort_pinned')
      .on(table.cohortId, table.createdAt)
      .where(
        sql`${table.parentId} IS NULL
          AND ${table.isPinned} = true
          AND ${table.deletedAt} IS NULL`
      ),

    contentLengthCheck: check(
      'discussions_content_length',
      sql`char_length(trim(${table.content})) BETWEEN 1 AND 10000`
    ),

    roleCheck: check(
      'discussions_author_role_check',
      sql`${table.authorRole} IN ('learner', 'teacher', 'admin', 'super_admin')`
    ),

    replyFeaturesCheck: check(
      'discussions_reply_features_check',
      sql`${table.parentId} IS NULL
        OR (${table.isPinned} = false AND ${table.isAnnouncement} = false)`
    ),

    deletionCheck: check(
      'discussions_deletion_consistency',
      sql`(${table.deletedAt} IS NULL AND ${table.deletedBy} IS NULL)
        OR ${table.deletedAt} IS NOT NULL`
    ),
  })
);

export type Discussion = typeof discussions.$inferSelect;
export type NewDiscussion = typeof discussions.$inferInsert;

// Inferred types
export type Cohort = typeof cohorts.$inferSelect;
export type NewCohort = typeof cohorts.$inferInsert;

export type CohortMembership = typeof cohortMemberships.$inferSelect;
export type NewCohortMembership = typeof cohortMemberships.$inferInsert;

export type CohortTeacher = typeof cohortTeachers.$inferSelect;
export type NewCohortTeacher = typeof cohortTeachers.$inferInsert;

export type CohortTransferRequest = typeof cohortTransferRequests.$inferSelect;
export type NewCohortTransferRequest = typeof cohortTransferRequests.$inferInsert;

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Team = typeof teams.$inferSelect;
export type NewTeam = typeof teams.$inferInsert;
export type Criterion = typeof criteria.$inferSelect;
export type NewCriterion = typeof criteria.$inferInsert;
export type EventJudge = typeof eventJudges.$inferSelect;
export type NewEventJudge = typeof eventJudges.$inferInsert;
export type Score = typeof scores.$inferSelect;
export type NewScore = typeof scores.$inferInsert;
export type Invitation = typeof invitations.$inferSelect;
export type NewInvitation = typeof invitations.$inferInsert;
export type EventParticipant = typeof eventParticipants.$inferSelect;
export type NewEventParticipant = typeof eventParticipants.$inferInsert;
export type TeamMember = typeof teamMembers.$inferSelect;
export type NewTeamMember = typeof teamMembers.$inferInsert;
export type OrganizationMember = typeof organizationMembers.$inferSelect;
export type NewOrganizationMember = typeof organizationMembers.$inferInsert;
export type Submission = typeof submissions.$inferSelect;
export type NewSubmission = typeof submissions.$inferInsert;
export type SubmissionAiScore = typeof submissionAiScores.$inferSelect;
export type NewSubmissionAiScore = typeof submissionAiScores.$inferInsert;

export type Course = typeof courses.$inferSelect;
export type NewCourse = typeof courses.$inferInsert;

export type Module = typeof modules.$inferSelect;
export type NewModule = typeof modules.$inferInsert;

export type Lesson = typeof lessons.$inferSelect;
export type NewLesson = typeof lessons.$inferInsert;

export type LearnerProgress = typeof learnerProgress.$inferSelect;
export type NewLearnerProgress = typeof learnerProgress.$inferInsert;

export type UserRole = typeof userRoles.$inferSelect;
export type NewUserRole = typeof userRoles.$inferInsert;

export type CourseComment = typeof courseComments.$inferSelect;
export type NewCourseComment = typeof courseComments.$inferInsert;

export type LessonComment = typeof lessonComments.$inferSelect;
export type NewLessonComment = typeof lessonComments.$inferInsert;
