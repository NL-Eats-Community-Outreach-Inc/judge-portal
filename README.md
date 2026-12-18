# JudgePortal

JudgePortal is a multi-tenant web application for hackathons, judging events, and classroom delivery. Organizations use the original event-management tools to run competitions, while the Classroom Portal provides courses, lessons, learner progress, class profiles, comments, cohorts, and cohort discussions.

This README is the starting point for developers joining the project. It covers the current repository structure, local setup, major subsystems, database workflow, permissions, and tests. When in doubt, treat the implementation in `lib/db/schema.ts`, `app/api/`, and the relevant feature helpers as the source of truth.

## Contents

- [Product areas and roles](#product-areas-and-roles)
- [Technology](#technology)
- [Repository map](#repository-map)
- [Local development setup](#local-development-setup)
- [Environment variables](#environment-variables)
- [Database workflow](#database-workflow)
- [Architecture and important code paths](#architecture-and-important-code-paths)
- [Classroom Portal](#classroom-portal)
- [Cohorts and discussions](#cohorts-and-discussions)
- [API route map](#api-route-map)
- [Authentication and authorization](#authentication-and-authorization)
- [Testing](#testing)
- [Common commands](#common-commands)
- [Operational cautions](#operational-cautions)
- [Current handoff notes](#current-handoff-notes)

## Product areas and roles

JudgePortal currently contains two major product areas.

### Event judging platform

- **Super admins** manage organizations and platform users, and can invite organization admins.
- **Admins** manage events within their organization, including teams, criteria, judge assignments, invitations, results, and exports.
- **Judges** work on events to which they are assigned. They score teams against applicable criteria and can leave comments.
- **Participants** browse eligible events, register, create or join teams using join codes, and manage team membership while the event permits it.

Events follow this lifecycle:

`setup` → `open` → `active` → `completed`

The implementation applies lifecycle restrictions to operations such as editing criteria, managing teams, deleting events, and scoring.

### Classroom Portal

The Classroom Portal is the in-house learning environment. It currently includes:

- **Learners:** browse the course catalogue, open courses and lessons, view supported lesson content, track lesson progress, use class profiles, comment on courses and lessons, and participate in their current cohort's discussion board.
- **Teachers:** manage courses, modules, lessons, and learning assets; view class members; and access discussions for cohorts assigned to them.
- **Admins:** manage cohorts and cohort membership/teacher assignments. Admins also have broad cohort access for discussion moderation and management.

A user's available roles are stored in the `user_roles` enum and role assignments are represented by `user_role`. The active role used by the application is distinct from the set of roles assigned to a user; see [Authentication and authorization](#authentication-and-authorization).

## Technology

| Area           | Technology                                                                 |
| -------------- | -------------------------------------------------------------------------- |
| Web framework  | Next.js 15 App Router                                                      |
| UI             | React 19, TypeScript, Tailwind CSS 3.4, Radix UI / shadcn components       |
| Database       | Supabase Postgres                                                          |
| ORM and schema | Drizzle ORM and Drizzle Kit                                                |
| Authentication | Supabase Auth with `@supabase/ssr`                                         |
| Course content | Sanity CMS / Portable Text                                                 |
| Video          | Mux uploads, assets, playback, and signed playback tokens                  |
| UI utilities   | Sonner, next-themes, dnd-kit, Lucide icons                                 |
| Unit tests     | Vitest with V8 coverage                                                    |
| Browser tests  | Playwright                                                                 |

## Project Structure

```
app/
  admin/                  Event administration UI and cohort management
  super-admin/            Organization and platform-user administration
  judge/                  Judge dashboard and scoring UI
  participant/            Event discovery, registration, and team UI
  classroom/
    learner/              Learner dashboard, catalogue, courses, lessons
    teacher/              Teacher course and lesson management
    components/shared/    Classroom layout, navigation, comments, discussions, profiles, and Meet the Class components
  api/                    Next.js Route Handlers (backend API)
  auth/                   Authentication pages and callback handling
  invite/                 Invitation acceptance page

components/               Shared application UI and UI primitives
lib/
  auth/                   Server/client auth and authorization helpers
  classroom/              Cohort, discussion, comments, and class-member helpers
  db/                     Drizzle client, schema, and database error helpers
  mux/                    Mux client and upload helpers
  sanity/                 Sanity clients
  supabase/               Supabase browser, server, and middleware clients
  utils/                  API errors, CSV, join codes, and general utilities
  config.ts               Compile-time feature flags

supabase/migrations/
  consolidated_setup.sql  Consolidated SQL setup (base database policies/functions)
  features/               Ordered feature migrations
  archive/                Historical migrations retained for reference

scripts/                  Database setup, seed, migration, backup, and comparison scripts
commands/                 Project-specific command/runbook scripts
AI/ backend/              optional proposal pre-screening service (not deployed)

tests/
  unit/                   Vitest tests for helpers and API route handlers
  e2e/                    Playwright browser tests and support utilities

.github/workflows/        CI workflows
```

## Local development setup

### Prerequisites

- Node.js 20 or newer
- npm
- A Supabase project with Postgres and Authentication enabled
- A Sanity project for Classroom Portal content
- Mux credentials for video upload and signed playback functionality

### 1. Install dependencies

```bash
git clone <repository-url>
cd judge-portal
npm install
```

### 2. Configure Supabase

In the Supabase dashboard:

1. Enable Email under Authentication → Sign In / Providers.
2. Turn off **Confirm email** for password-based local sign-up. The project does not currently use an SMTP provider; see [Email behaviour](#email-behaviour).
3. Add the local application URL (for example, `http://localhost:3000`) to Authentication → URL Configuration.
4. Copy the project URL, anon/public key, service-role key, and Postgres connection string.

### 3. Create `.env.local`

Start with the required values below, then add the service credentials needed for the features you intend to run. Do not commit `.env.local` or share service-role, database, Mux, or Sanity tokens.

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
DATABASE_URL=<postgres-connection-string>

NEXT_PUBLIC_SANITY_PROJECT_ID=<sanity-project-id>
NEXT_PUBLIC_SANITY_DATASET=<sanity-dataset>
SANITY_API_READ_TOKEN=<sanity-read-token>
SANITY_API_WRITE_TOKEN=<sanity-write-token>

MUX_TOKEN_ID=<mux-token-id>
MUX_TOKEN_SECRET=<mux-token-secret>
MUX_SIGNING_KEY_PRIVATE=<mux-signing-private-key>
MUX_WEBHOOK_SECRET=<mux-webhook-signing-secret>
```

`DATABASE_URL` should be a Supabase Postgres connection string. For Supabase pooler URLs using port `6543`, `drizzle.config.ts` rewrites the pooler port to `5432` for Drizzle Kit introspection; the application connection string itself is not rewritten there.

### 4. Set up the database

**Important:** `npm run db:setup` runs `drizzle-kit push --force`. It is intended for a fresh/test database and can alter or destroy existing schema state. Read [Database workflow](#database-workflow) and [Operational cautions](#operational-cautions) before running it. Do not point it at production.

For a fresh database, the setup script currently refuses database URLs that do not match the repository's configured test project unless `DB_SETUP_ALLOW_ANY_PROJECT=true` is explicitly set. That override is for provisioning a genuinely new project only; it is not a general production bypass.

```bash
npm run db:setup
npm run db:update
```

To create the sample event-platform data as well:

```bash
npm run db:setup:seed
```

The seed is primarily for the event/judging workflow. Classroom E2E setup separately provisions its learner and teacher accounts and course fixtures.

### 5. Start the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 6. Create or assign an initial user

The application stores the Supabase Auth identity and application profile/role data separately. For a first local administrator, create the Auth user and ensure the matching application user/role assignment is present in the database. The relevant tables are `users` and `user_roles`; inspect `lib/db/schema.ts` and `lib/auth/` before manually editing role data.

For an event-platform admin, the user also needs the appropriate `organization_id`. Classroom admin permissions are checked against the active `admin` role and cohort authorization rules.

## Database workflow

### Schema source

The Drizzle schema is maintained in `lib/db/schema.ts`. It defines the application tables and enums. Current table groups include:

- **Organizations and events:** `organizations`, `events`
- **Judging:** `teams`, `criteria`, `event_judges`, `scores`
- **Accounts and membership:** `users`, `user_profiles`, `profile_update_limits`, `user_roles`, `invitations`, `event_participants`, `team_members`, `organization_members`
- **Classroom content and progress:** `courses`, `modules`, `lessons`, `learner_progress`
- **Comments and cohort learning:** `course_comments`, `lesson_comments`, `cohorts`, `cohort_memberships`, `cohort_teachers`, `cohort_transfer_requests`, `discussions`
- **Optional submissions:** `submissions`, `submission_ai_scores`

The schema currently defines 26 tables. Read the actual schema before making structural changes; this README is an orientation aid, not a replacement for the schema definitions.

### Migration layout

- `supabase/migrations/consolidated_setup.sql` contains consolidated database setup, including supporting SQL objects such as policies, functions, and triggers.
- `supabase/migrations/features/` contains numbered feature migrations. Current feature files include invitations, multi-tenant participants, submissions, LearnWorlds removal, constraint/timestamp alignment, learner and teacher roles, comments/profiles, cohorts, and discussions.
- `supabase/migrations/archive/` contains historical migrations. These are retained for reference and are not the current feature-migration sequence.

Apply feature migrations with:

```bash
npm run db:update
```

### Useful database commands

```bash
npm run dev                 # dev server (Turbopack)
npm run build && npm start  # production build; type and lint errors fail the build
npm run lint                # ESLint
npm run typecheck           # tsc --noEmit
npm run format[:check]      # Prettier
npm run test:unit           # Vitest (tests/unit/**)
npm run test:unit:coverage  # Vitest with the coverage report
npm run test:e2e            # Playwright (needs a running dev server and a test database)

npm run db:setup[:seed]     # create schema (+ seed)
npm run db:update [name…]   # apply all feature migrations, or the named ones
npm run db:push             # drizzle-kit push: fresh databases only. On a populated database it DROPS every
                            # RLS policy the schema does not declare (all of them); re-apply consolidated_setup.sql after it
npm run db:generate         # drizzle migration from schema diff
npm run db:studio           # Drizzle Studio
npm run db:backup           # JSON backup of DATABASE_URL into backups/
npm run db:backup:prod      # same, for the commented production URL in .env.local
npm run db:reset:test       # wipe the test project (public schema + auth users) before a from-scratch db:setup:seed + db:update
                            # db:setup runs `drizzle-kit push --force` first: it and db:seed refuse any project but the test one
                            # unless DB_SETUP_ALLOW_ANY_PROJECT=true (a fresh project); the Playwright helpers refuse it outright
npm run setup:email-template
```

A database comparison script is also present at `scripts/compare-databases.ts`. It compares `DATABASE_URL` with `COMPARE_DATABASE_URL` and reports differences in tables, columns, enums, constraints, indexes, policies, triggers, and functions.

## Architecture and important code paths

### Request flow

The application uses the Next.js App Router. UI pages and components live under `app/`; backend endpoints are Next.js Route Handlers under `app/api/`. Route handlers authenticate the request, validate input, enforce role/organization/cohort access, perform database operations through Drizzle, and return JSON responses.

### Database access

- `lib/db/schema.ts` is the Drizzle schema source.
- `lib/db/index.ts` creates/exports the database client.
- `lib/db/errors.ts` contains database constraint/error helpers.
- `lib/auth/` contains server-side authentication and authorization helpers.
- `lib/utils/api-errors.ts` standardizes API error responses.

Prefer using existing helpers instead of implementing a new authentication, authorization, or error-handling pattern in an individual route.

### Supabase

Supabase provides authentication and Postgres hosting. Client creation is separated by execution context:

- `lib/supabase/client.ts` — browser client.
- `lib/supabase/server.ts` — server client.
- `lib/supabase/middleware.ts` and root `middleware.ts` — session/middleware integration.

The service-role key is for trusted server-side operations and test setup only. It bypasses normal user-level RLS protections and must never be sent to client code.

### Sanity

Sanity stores and serves structured course content. The clients are separated by use:

- `lib/sanity/client.ts` — public/CDN client.
- `lib/sanity/server-client.ts` — server-side read client.
- `lib/sanity/write-client.ts` — authenticated write client used for content editing.

### Mux

Mux handles video uploads, asset status, and playback. Relevant code lives in `lib/mux/` and `app/api/teacher/mux/`. Learner playback uses a server endpoint to obtain signed playback access; do not expose Mux API credentials or signing keys to the browser.

## Classroom Portal

### Main UI locations

- `app/classroom/learner/` — learner-facing dashboard, catalogue, course/module/lesson views, discussions, and Meet the Class.
- `app/classroom/teacher/` — teacher-facing course management, lesson editor, discussions, and Meet the Class.
- `app/classroom/components/shared/` — shared classroom layout, sidebar/navigation, comments, discussions, profiles, and class components.
- `app/admin/components/cohort-management.tsx` — admin cohort management interface.

### Course content model

The Drizzle schema contains `courses`, `modules`, and `lessons`, with learner progress tracked in `learner_progress`. Course and lesson content is integrated with Sanity; video assets and playback are integrated with Mux. Read the teacher and learner API handlers before changing the content model or the relationship between database records and Sanity documents.

### Learner functionality

The learner API is under `app/api/learner/`. It includes catalogue and course retrieval, lesson retrieval, file preview, video-token issuance, and progress retrieval/updates. Course and lesson comments use the separate `/api/comments/` endpoints.

### Teacher functionality

The teacher API is under `app/api/teacher/`. It includes course, module, and lesson management; image/file asset uploads; and Mux upload/asset/webhook endpoints. Teacher content writes depend on the Sanity write token and the configured Mux credentials for video workflows.

### Comments and profiles

Course and lesson comments are separate resources backed by `course_comments` and `lesson_comments`. Shared comment UI is under `app/classroom/components/shared/comments/`. Profile and avatar endpoints/components are separate from the course content APIs.

## Cohorts and discussions

Cohorts group learners and teachers for classroom discussion. The main implementation is spread across:

- `app/admin/components/cohort-management.tsx` — admin-facing cohort management UI.
- `app/api/cohort/` — cohort listing/creation, cohort detail/update/archive, membership, teacher assignment, and people-directory APIs.
- `lib/classroom/cohorts.ts` — cohort validation and access-control helpers.
- `app/api/discussions/` — cohort discussion feed, individual discussion operations, and replies.
- `lib/classroom/discussions.ts` — discussion role checks, cohort authorization, date-window checks, and request validation.
- `app/classroom/components/shared/discussions/` — shared discussion UI.
- `app/classroom/learner/discussions/` and `app/classroom/teacher/discussions/` — role-specific discussion pages.

### Cohort access rules in the current implementation

- Admins can access all cohorts.
- Teachers can access cohorts to which they are assigned through `cohort_teachers`.
- Learners can access only a cohort where they have an active membership in `cohort_memberships`.
- Historical membership statuses do not grant current discussion access.
- Discussion access is additionally limited to cohorts with `active` status and the current date within the cohort's configured start/end date window, interpreted in the cohort timezone.

Cohort statuses are `draft`, `active`, `completed`, and `archived`. Membership statuses are `active`, `completed`, `withdrawn`, and `transferred`. Cohort names are validated against the `Cohort n` naming convention.

Before changing cohort membership or discussion permissions, read `lib/classroom/cohorts.ts` and `lib/classroom/discussions.ts`, then verify the corresponding API route. These checks are security boundaries, not just UI visibility rules.

## API route map

All backend routes are Next.js Route Handlers under `app/api/`. The following is a high-level index; inspect the route source for supported HTTP methods, payloads, response shapes, and authorization rules.

| Route prefix          | Responsibility                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `/api/admin/`         | Organization-scoped event administration, teams, criteria, judge assignments, invitations, users, results, and CSV exports |
| `/api/super-admin/`   | Platform-level organization and user administration                                                                        |
| `/api/judge/`         | Assigned event, team, scoring, completion, and organization access                                                         |
| `/api/participant/`   | Event discovery/registration and team create/join/update/leave/member management                                           |
| `/api/learner/`       | Learner catalogue, courses, lessons, progress, file preview, and video playback token                                      |
| `/api/teacher/`       | Course/module/lesson management, asset upload, and Mux workflows                                                           |
| `/api/cohort/`        | Cohorts, cohort membership, teacher assignments, and people directory                                                      |
| `/api/discussions/`   | Cohort discussion feed, individual discussion operations, and replies                                                      |
| `/api/comments/`      | Course and lesson comments                                                                                                 |
| `/api/classroom/`     | Classroom member directory                                                                                                 |
| `/api/profile/`       | User profile and avatar management                                                                                         |
| `/api/user-roles/`    | Assigned and active role information/switching                                                                             |
| `/api/invite/`        | Invitation validation and acceptance                                                                                       |
| `/api/organizations/` | Public organization listing                                                                                                |
| `/api/settings/`      | Account settings such as password changes                                                                                  |
| `/api/auth/`          | Auth callback and sign-up completion                                                                                       |
| `/api/submissions/`   | Optional team proposal submission endpoint; currently feature-disabled                                                     |

## Authentication and authorization

Supabase Auth identifies the signed-in user. Application role and organization information is loaded from the application's database. The role model supports `super_admin`, `admin`, `judge`, `participant`, `teacher`, and `learner`.

The `user_roles` table supports role assignments independently of the active role on the user record. Role-protected helpers in `lib/auth/` check both the active role and the corresponding assignment. The user can have multiple assigned roles while using one active role at a time.

Other authorization boundaries include:

- Admin APIs scope event operations to the admin's organization.
- Judges can access only events to which they are assigned.
- Participant team operations validate registration, membership, event status, and team rules.

When adding a route, follow the established `authServer` and API error patterns. Add tests for unauthenticated access, wrong roles, cross-organization/cohort access, validation failures, and successful operations as appropriate.

## Email behaviour

There is no SMTP provider and none is planned; the Supabase built-in mailer allows two emails per hour for the whole project, so every email-dependent control is switched off (`EMAIL_FEATURES_ENABLED` in `lib/config.ts`):

- Login and sign-up offer the password form only.
- Invitation links do not send anything: the admin copies the link, the invitee opens it and chooses a password.
- `/auth/forgot-password` tells the user to contact the organizer. The account holder sets a new password for the user in the Supabase dashboard (Authentication → Users); the dashboard's "send password recovery" option is not used because it sends an email.

## Feature flags

| Flag                     | Value   | Effect                                                                                      |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------- |
| `EMAIL_FEATURES_ENABLED` | `false` | Hides passwordless login/sign-up, the forgot-password form and the OTP invitation step      |
| `SUBMISSIONS_ENABLED`    | `false` | Hides the team proposal form; `POST /api/submissions` answers 404; scorer is never called   |

Both are compile-time constants; the code behind them is kept, not deleted.

## Testing

Two automated layers, plus a scripted manual pass:

| Layer      | Runner     | Location        | Scope                                                                                                            |
| ---------- | ---------- | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Unit       | Vitest     | `tests/unit/**` | Pure helpers and every route handler under `app/api/**`, with the database and auth mocked                       |
| End to end | Playwright | `tests/e2e/**`  | Real browser against `npm run dev` (or the production build) and the test Supabase project, one context per role |

### Unit tests

```bash
npm run test:unit                                   # all specs
npm run test:unit:coverage                          # + text and HTML coverage (coverage/) for lib/ and app/api/
npm run test:unit:watch
npx vitest run tests/unit/lib/results.spec.ts       # one spec
npx vitest run tests/unit/api/judge                 # one area
```

Configuration: `vitest.config.ts` (`environment: node`, `@/*` alias, `@vitest/coverage-v8` over `lib/**` and `app/api/**/route.ts`, no threshold gate yet).

#### Helpers (`tests/unit/test-utils/`)

| File                 | Provides                                                                                                                                                                                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mock-db.ts`         | `buildDbMock()` (the shape for `vi.mock('@/lib/db')`: `select`, `selectDistinct`, `insert`, `update`, `delete`, `execute`, `transaction`), `mockSelectSequence` (one result per `db.select()` call, in order), `buildMutationMock`, `buildFailingMutationMock`, `resetDbMock` |
| `mock-request.ts`    | `mockRequest(url, { method, body })` and `mockParams({...})` for Next 15 route handlers                                                                                                                                                                                       |
| `route-harness.ts`   | `buildAuthServerMock` / `signInAs` / `signOut` (the `authServer` object for `vi.mock('@/lib/auth')`), `buildOrgMock` / `scopeToOrg` (`getAdminOrgId`, `requireEventInOrg`), `uniqueViolation(constraint)`, `expectApiError(response, status, code)`, `expectJson`             |
| `results-fixture.ts` | The verification runbook §3 dataset in the shape `lib/db/results.ts` returns                                                                                                                                                                                                  |
          
### End-to-end tests

Playwright tests live in `tests/e2e/`. They exercise the real application in a browser against a dedicated Supabase test project.

Before running E2E tests:

1. Point `.env.local` at the dedicated **test** Supabase project.
2. Set `ALLOW_TEST_UTILITIES=true` in that test-only environment.
3. Ensure `SUPABASE_SERVICE_ROLE_KEY` is configured for the test project.
4. Ensure the app's other required environment variables are present.
5. Start the application with `npm run dev` in a separate terminal.
6. Install Chromium if needed: `npx playwright install chromium`.

Then run:

```bash
npm run test:e2e
```

`playwright.config.ts` sets `testDir` to `tests/e2e`, uses one worker, disables full parallelism, sets a 90-second test timeout, and loads `.env.local` before setup. It defines separate projects for the general Chromium suite and the classroom teacher/learner lifecycle.

The global setup in `tests/e2e/global-setup.ts` creates or repairs the configured E2E accounts, prepares the `QA Organization`, clears leftover QA events, signs the accounts in through the UI, and saves browser storage states under `tests/e2e/.auth/`. The service-role helper refuses to load unless `ALLOW_TEST_UTILITIES=true`.

Account definitions and optional environment overrides are in `tests/e2e/support/accounts.ts`. The configured roles are admin, three judges, two participants, super admin, learner, and teacher. The classroom learner project has a seed setup and cleanup lifecycle; do not remove or bypass it without understanding the dependent specs.

#### Running

```bash
npx playwright test                                                     # everything (about 24 minutes)
npx playwright test --grep @smoke --project=chromium                    # login-roles, event-lifecycle, scoring
npx playwright test tests/e2e/judge/scoring.spec.ts --project=chromium  # one spec
npx playwright test tests/e2e/admin/results.spec.ts --project=chromium --debug
npx playwright show-report
RUNBOOK=1 npx playwright test tests/e2e/runbook --project=chromium      # the scripted verification pass
BURST=1 npx playwright test tests/e2e/judge/burst.spec.ts --project=chromium   # the scoring burst
```

Against the production build (what Vercel serves; the dev server compiles on demand and would measure Turbopack):

```bash
npm run build && npm start                                              # port 3000, same .env.local
npx playwright test --project=chromium --grep @smoke
RUNBOOK=1 npx playwright test tests/e2e/runbook --project=chromium
BURST=1 npx playwright test tests/e2e/judge/burst.spec.ts --project=chromium
```

The burst prints one line (`burst: 400 requests, 0 non-200, p50 … ms, p95 … ms, max … ms, … ms wall`) and attaches the per-request samples to the report; it asserts every save answers 200, p95 under 2,000 ms, and every team's Total, Average and Weighted equal to `lib/results.ts` over the posted rows.

#### Specs

| Spec                                       | Journey                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth/login-roles.spec.ts` (`@smoke`)      | Landing → login page (email, password, no Passwordless tab, no forgot-password link); wrong password; forgot-password page; protected pages redirect visitors while `/api/admin/event` answers `401` JSON (A4); each role logs in, lands on its dashboard, is bounced from the other three areas, signs out; the admin sees five tabs, the super admin two; the five admin tabs fit at 375 px (H2)                                                                                                                                                                                                                                                           |
| `auth/signup.spec.ts`                      | Participant (2 steps) and judge (3 steps, picks the organization) sign-up with a password; the accounts are removed afterwards                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `admin/event-lifecycle.spec.ts` (`@smoke`) | Create with the runbook values → edit → `setup → open → active → completed`; delete refused when not `setup` (UI disabled, `400 INVALID_STATUS` from the API); `PUT` without `status`, `description` or `maxTeamSize` leaves them alone (C12); a bad team size and `POST { status: 'active' }` are refused (C13); `completed → setup` refused; walk back and delete                                                                                                                                                                                                                                                                                         |
| `admin/criteria.spec.ts`                   | The four runbook criteria with the weight notice; duplicate name and min ≥ max refused; a weight past 100 refused; keyboard reorder persists across reload; editing locked when `active`; the API refuses PUT, DELETE, POST and reorder with `400 INVALID_STATUS` while `active` and allows PUT again in `open` (H10)                                                                                                                                                                                                                                                                                                                                       |
| `admin/teams.spec.ts`                      | The four runbook teams with award types (Gamma's name has a quote and a comma); duplicate name message; reorder persists; the API refuses a team delete while `active` and the scores stay, allowed again in `open` (H10); ten rounds of two team creates and two criteria creates at once all answer 201 with distinct orders (H12); 25 teams × 20 alternating reorders through the API all answer 200 (H7)                                                                                                                                                                                                                                                |
| `admin/judge-assignment.spec.ts`           | Assign two judges in the dialog; judge 1 sees and opens the event, judge 3 does not; unassign judge 2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `admin/invitations.spec.ts`                | Invite Users → link (no email) → fresh context sets a password → `/judge` with the membership; link single-use; an existing judge is sent to login and gains the organization after "Accept invitation"; the old `/invite/<token>/verify` URL lands on the invitation page and `POST /api/invite/validate` answers 404 (H8); a revoked link is refused; sync-users creates a missing profile as a member of the organization (H5)                                                                                                                                                                                                                           |
| `judge/scoring.spec.ts` (`@smoke`)         | `open` event locked out; judge 1 scores the §3 dataset with the auto-save check mark, criteria follow the award type, comment without score refused, sidebar icons; judge 2 independent; upsert; `open` locks everyone out, `active` restores the scores; a score chosen just before leaving or switching team is still saved (E9); at 375 px the team list sits behind the menu, scoring works and dark mode switches (H2); an expired session says so instead of showing an empty list (H9); a judge unassigned while a team is open gets "No active event", loses nothing and saves once re-assigned; the event completed while a team is open refuses the next click, keeps what was saved, and saves again once `active`; a save that never reaches the server shows the error state and a toast, and the same click saves once the network is back (H13) |
| `judge/burst.spec.ts` (`BURST=1`)          | Ten throw-away judges (`qa-burst-judge-01..10@test.com`, created and removed by the spec) sign in through the login form and score ten `both` teams on four criteria at once, one request in flight per judge (400 saves); every response 200, p95 under 2,000 ms, every team Judge Count 10 / Total Scores 40 and the three modes equal to `lib/results.ts`; prints the timings; skipped unless `BURST=1` is set; Chromium only                                                                                                                                                                                                                           |
| `admin/results.spec.ts`                    | The §3 dataset through the judge API: API and Results tab match §3.1 in Total, Average and Weighted; summary cards 14 / 3 / 2 / 88 %; award-type filter; the export button downloads; the rankings and matrix CSVs parse and match with Gamma escaped; M1–M4; M5 puts a Tie badge on Alpha and Beta in Total and Average and `yes` in the CSV's `Tied` column (F10); the comments export lists every counted score with the E4 comment escaped and a `=QA-Formula` name prefixed in every CSV (F11); a non-applicable score row counts nowhere; a completed event still serves the three exports                                                           |
| `participant/teams.spec.ts`                | `setup` event invisible; logged-out deep link returns after login; register; create (join code format); duplicate name; wrong code; join; full team; rename; regenerate (old code dead); leave as member and creator; creator transfer; the creator removes a member who can join again, nobody else can (D11); the admin Teams tab shows an admin-created team's join code with a copy button and a participant joins with it (D12); two creates at once; two participants taking the last seat at once (one 201, one `TEAM_FULL`); two creates with the same name at once (one 201, one `DUPLICATE_TEAM_NAME`); lock banner when `active`                 |
| `super-admin/organizations.spec.ts`        | Create an organization; invite an admin who accepts with a password and lands on the new organization's dashboard; change a user's role; list users                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `runbook/full-pass.spec.ts` (`RUNBOOK=1`)  | The verification runbook Phase A–H as one continuous pass with the §3 dataset, the three CSVs, M1–M5, C12/C13, D11/D12, E9, F10/F11, H6–H12 (role guard, reorder stress, old verify URL, expired session, the status guards for teams and criteria while `active`, the super admin refused to delete a scored judge, two admin creates at once), an invitation link, sync-users, and the §6 row-count check back to baseline; skipped unless `RUNBOOK=1` is set                                                                                                                                                                                             |

## License

See [LICENSE](./LICENSE).
