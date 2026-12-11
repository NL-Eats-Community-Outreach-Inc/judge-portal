import { test, expect } from '../../../support/fixtures';
import {
  deleteLearnerLifecycleState,
  hasLearnerLifecycleState,
  readLearnerLifecycleState,
} from '../../support/learner-lifecycle-state';

test('learner teardown deletes only its own seeded course', async ({ teacherApi, learnerApi }) => {
  test.skip(!hasLearnerLifecycleState(), 'Learner setup did not create a lifecycle course.');
  const state = readLearnerLifecycleState();

  const coursesResponse = await teacherApi.get('/api/teacher/courses');
  expect(
    coursesResponse.ok(),
    'Teacher course list must be available for learner cleanup'
  ).toBeTruthy();
  const courses = (await coursesResponse.json()) as Array<{
    id: string;
    title: string;
    slug: string;
  }>;
  const ownedCourse = courses.find(
    (course) => course.slug === state.courseSlug && course.title === state.courseTitle
  );

  if (ownedCourse) {
    const deleteResponse = await teacherApi.delete(
      `/api/teacher/courses/${encodeURIComponent(ownedCourse.slug)}`
    );
    const body = await deleteResponse.text();
    expect(
      deleteResponse.ok(),
      `Learner seed course deletion failed (${deleteResponse.status()}): ${body}`
    ).toBeTruthy();
    expect(JSON.parse(body).success).toBe(true);
  }

  if (state.courseSlug) {
    const teacherVerify = await teacherApi.get(
      `/api/teacher/courses/${encodeURIComponent(state.courseSlug)}`
    );
    expect(teacherVerify.status()).toBe(404);

    const learnerVerify = await learnerApi.get(
      `/api/learner/courses/${encodeURIComponent(state.courseSlug)}`
    );
    expect(learnerVerify.status()).toBe(404);
  }

  // The existing course DELETE route removes its lesson documents and database
  // rows. Sanity binary assets uploaded for image/file blocks are not deleted by
  // that route, so those two orphaned assets are intentionally not auto-deleted
  // by this test helper (the API exposes no asset-delete route).
  deleteLearnerLifecycleState();
});
