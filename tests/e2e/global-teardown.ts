import { existsSync } from 'node:fs';
import { request } from '@playwright/test';
import { storageStatePath } from './support/accounts';
import {
  deleteLifecycleState,
  readLifecycleState,
  hasLifecycleState,
} from './classroom/support/lifecycle-state';
import {
  deleteLearnerLifecycleState,
  readLearnerLifecycleState,
  hasLearnerLifecycleState,
} from './classroom/support/learner-lifecycle-state';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

async function deleteOwnedCourse(
  teacherApi: Awaited<ReturnType<typeof request.newContext>>,
  learnerApi: Awaited<ReturnType<typeof request.newContext>>,
  state: { courseTitle: string; courseSlug: string }
) {
  const response = await teacherApi.get('/api/teacher/courses');
  if (!response.ok()) {
    throw new Error(`Could not retrieve teacher courses: ${response.status()}`);
  }

  const courses = (await response.json()) as Array<{
    title: string;
    slug: string;
  }>;

  const owned = courses.find(
    (course) =>
      course.title === state.courseTitle && (!state.courseSlug || course.slug === state.courseSlug)
  );

  if (!owned) {
    console.log(`Course already absent: ${state.courseTitle}`);
    return;
  }

  const deletion = await teacherApi.delete(
    `/api/teacher/courses/${encodeURIComponent(owned.slug)}`
  );

  if (!deletion.ok()) {
    throw new Error(
      `Failed to delete ${state.courseTitle}: ${deletion.status()} ${await deletion.text()}`
    );
  }

  const verify = await teacherApi.get(`/api/teacher/courses/${encodeURIComponent(owned.slug)}`);

  if (verify.status() !== 404) {
    throw new Error(`Course still exists after deletion: ${state.courseTitle}`);
  }

  const learnerVerify = await learnerApi.get(
    `/api/learner/courses/${encodeURIComponent(owned.slug)}`
  );

  if (learnerVerify.status() !== 404) {
    throw new Error(`Learner can still access deleted course: ${state.courseTitle}`);
  }

  console.log(`Deleted and verified: ${state.courseTitle}`);
}

export default async function globalTeardown() {
  const authPath = storageStatePath('teacher');

  if (!existsSync(authPath)) {
    throw new Error('Teacher authentication state is missing; cannot safely clean up.');
  }

  const teacherApi = await request.newContext({
    baseURL: BASE_URL,
    storageState: authPath,
  });

  const learnerApi = await request.newContext({
    baseURL: BASE_URL,
    storageState: storageStatePath('learner'),
  });

  const errors: string[] = [];

  try {
    if (hasLifecycleState()) {
      try {
        await deleteOwnedCourse(teacherApi, learnerApi, readLifecycleState());
        deleteLifecycleState();
      } catch (error) {
        errors.push(`Teacher course cleanup: ${String(error)}`);
      }
    }

    if (hasLearnerLifecycleState()) {
      try {
        await deleteOwnedCourse(teacherApi, learnerApi, readLearnerLifecycleState());
        deleteLearnerLifecycleState();
      } catch (error) {
        errors.push(`Learner course cleanup: ${String(error)}`);
      }
    }
  } finally {
    await teacherApi.dispose();
    await learnerApi.dispose();
  }

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }
}
