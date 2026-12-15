import { test } from '../../../support/fixtures';
import { seedLearnerCourse } from '../../support/learner-course-seed';

test('backend seeds an isolated learner course with every supported content format', async ({
  teacherApi,
  learnerApi,
}) => {
  const state = await seedLearnerCourse(teacherApi, learnerApi);
  console.log(
    `Seeded learner E2E course "${state.courseTitle}" (${state.courseSlug}) with ${Object.keys(state.lessons).length} lessons.`
  );
});
