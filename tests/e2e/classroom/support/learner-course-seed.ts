import type { APIRequestContext, APIResponse } from '@playwright/test';
import {
  deleteLearnerLifecycleState,
  writeLearnerLifecycleState,
  readLearnerLifecycleState,
  type LearnerLifecycleState,
  type LearnerLessonKey,
} from './learner-lifecycle-state';

const imagePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsWHCCgYGBiYGBgYGBAQAWWgHksUzpDAAAAABJRU5ErkJggg==',
  'base64'
);

function key() {
  return Math.random().toString(36).slice(2, 12);
}

async function expectStatus(response: APIResponse, expected: number, operation: string) {
  const body = await response.text();
  if (response.status() !== expected) {
    throw new Error(`${operation} failed (${response.status()}, expected ${expected}): ${body}`);
  }
  return body ? JSON.parse(body) : {};
}

async function createLesson(
  teacherApi: APIRequestContext,
  state: LearnerLifecycleState,
  lesson: { title: string; description: string; contentBlocks: Record<string, unknown>[] }
) {
  const created = (await expectStatus(
    await teacherApi.post('/api/teacher/lessons', {
      data: {
        courseSlug: state.courseSlug,
        moduleSlug: state.moduleSlug,
        title: lesson.title,
        description: lesson.description,
      },
    }),
    201,
    `Create lesson "${lesson.title}"`
  )) as { lesson: { id: string; slug: string }; sanityDocumentId: string };

  const query = new URLSearchParams({
    courseSlug: state.courseSlug,
    moduleSlug: state.moduleSlug,
  });
  await expectStatus(
    await teacherApi.patch(
      `/api/teacher/lessons/${encodeURIComponent(created.lesson.slug)}?${query}`,
      { data: { contentBlocks: lesson.contentBlocks } }
    ),
    200,
    `Save content blocks for "${lesson.title}"`
  );

  return {
    title: lesson.title,
    slug: created.lesson.slug,
    id: created.lesson.id,
  };
}

function textBlock(text: string) {
  return {
    _type: 'textBlock',
    _key: key(),
    content: [
      {
        _type: 'block',
        _key: key(),
        style: 'normal',
        markDefs: [],
        children: [{ _type: 'span', _key: key(), text, marks: [] }],
      },
    ],
  };
}

function videoBlock(assetId: string, title: string) {
  return {
    _type: 'videoBlock',
    _key: key(),
    title,
    description: `Reusable Mux video for ${title}.`,
    video: {
      _type: 'mux.video',
      asset: {
        _type: 'reference',
        _ref: `mux-video-${assetId}`,
        _weak: true,
      },
    },
  };
}

/**
 * Creates an isolated learner course using the same authenticated teacher API
 * routes used by the application. The course is written to lifecycle state as
 * soon as it exists so the teardown can recover from a partially failed seed.
 */
export async function seedLearnerCourse(
  teacherApi: APIRequestContext,
  learnerApi: APIRequestContext
) {
  deleteLearnerLifecycleState();

  const runId = `${Date.now().toString(36)}-${key()}`;
  const state: LearnerLifecycleState = {
    courseTitle: `E2E Learner Seed ${runId}`,
    courseSlug: '',
    courseDescription: `Dedicated learner E2E course ${runId}.`,
    moduleTitle: `Learner E2E Module ${runId}`,
    moduleSlug: '',
    videoAssetId: '',
    lessons: {},
  };

  const muxResponse = await teacherApi.get('/api/teacher/mux/assets?limit=50');
  const muxBody = (await expectStatus(muxResponse, 200, 'Load Mux asset library')) as {
    assets?: Array<{ id: string; status: string; playbackId: string | null }>;
  };
  const video = muxBody.assets?.find(
    (asset) => asset.status === 'ready' && Boolean(asset.playbackId)
  );
  if (!video) {
    throw new Error(
      'The Mux test account needs at least one ready asset with a playback ID before learner E2E seeding can run.'
    );
  }
  state.videoAssetId = video.id;

  const course = (await expectStatus(
    await teacherApi.post('/api/teacher/courses', {
      data: { title: state.courseTitle, description: state.courseDescription },
    }),
    201,
    'Create learner E2E course'
  )) as { slug: string };
  state.courseSlug = course.slug;
  writeLearnerLifecycleState(state);

  const modules = (await expectStatus(
    await teacherApi.post('/api/teacher/modules', {
      data: {
        courseSlug: state.courseSlug,
        title: state.moduleTitle,
        description: 'Dedicated module for isolated learner E2E coverage.',
      },
    }),
    201,
    'Create learner E2E module'
  )) as { slug: string };
  state.moduleSlug = modules.slug;
  writeLearnerLifecycleState(state);

  const textOnlyText = `Seeded text-only lesson content ${runId}.`;
  const combinedText = `Seeded combined lesson text ${runId}.`;
  const allText = `Seeded complete lesson text ${runId}.`;
  const imageAlt = `E2E learner seed image ${runId}`;
  const imageCaption = `Image block caption ${runId}`;
  const fileTitle = `E2E Lesson Notes ${runId}`;
  const fileDescription = `Downloadable learner notes ${runId}`;
  const fileContent = `E2E downloadable file preview ${runId}`;
  const videoTitle = `E2E Mux Video ${runId}`;

  // Create real Sanity assets through the same upload endpoints used by the editor.
  const imageUpload = (await expectStatus(
    await teacherApi.post('/api/teacher/assets/image', {
      multipart: {
        file: {
          name: `e2e-learner-${runId}.png`,
          mimeType: 'image/png',
          buffer: imagePng,
        },
      },
    }),
    201,
    'Upload learner E2E image'
  )) as { asset: { _id: string } };
  state.imageAssetId = imageUpload.asset._id;
  writeLearnerLifecycleState(state);

  const fileUpload = (await expectStatus(
    await teacherApi.post('/api/teacher/assets/file', {
      multipart: {
        file: {
          name: `e2e-learner-notes-${runId}.txt`,
          mimeType: 'text/plain',
          buffer: Buffer.from(fileContent, 'utf8'),
        },
      },
    }),
    201,
    'Upload learner E2E file'
  )) as { asset: { _id: string } };
  state.fileAssetId = fileUpload.asset._id;
  writeLearnerLifecycleState(state);

  const textOnly = await createLesson(teacherApi, state, {
    title: `Text Only ${runId}`,
    description: 'A lesson containing only a text block.',
    contentBlocks: [textBlock(textOnlyText)],
  });
  state.lessons.textOnly = { ...textOnly, textContent: textOnlyText };
  writeLearnerLifecycleState(state);

  const videoOnly = await createLesson(teacherApi, state, {
    title: `Video Only ${runId}`,
    description: 'A lesson containing only a video block.',
    contentBlocks: [videoBlock(video.id, videoTitle)],
  });
  state.lessons.videoOnly = { ...videoOnly, videoTitle };
  writeLearnerLifecycleState(state);

  const combined = await createLesson(teacherApi, state, {
    title: `Text and Video ${runId}`,
    description: 'A lesson containing both text and video blocks.',
    contentBlocks: [textBlock(combinedText), videoBlock(video.id, videoTitle)],
  });
  state.lessons.combined = { ...combined, textContent: combinedText, videoTitle };
  writeLearnerLifecycleState(state);

  const allContent = await createLesson(teacherApi, state, {
    title: `All Content Blocks ${runId}`,
    description: 'A lesson containing text, image, file, and video blocks.',
    contentBlocks: [
      textBlock(allText),
      {
        _type: 'imageBlock',
        _key: key(),
        caption: imageCaption,
        alt: imageAlt,
        image: {
          _type: 'image',
          asset: { _type: 'reference', _ref: imageUpload.asset._id },
        },
      },
      {
        _type: 'fileBlock',
        _key: key(),
        title: fileTitle,
        description: fileDescription,
        file: {
          _type: 'file',
          asset: { _type: 'reference', _ref: fileUpload.asset._id },
        },
      },
      videoBlock(video.id, videoTitle),
    ],
  });
  state.lessons.allContent = {
    ...allContent,
    textContent: allText,
    videoTitle,
    imageAlt,
    imageCaption,
    fileTitle,
    fileDescription,
    fileContent,
  };
  writeLearnerLifecycleState(state);

  // Verify the learner can see the exact seeded course and all four lessons.
  const catalogResponse = await learnerApi.get('/api/learner/catalog');
  const catalogBody = (await expectStatus(
    catalogResponse,
    200,
    'Verify learner catalogue'
  )) as Array<{
    course: { slug: string };
    lessons: Array<{ slug: string; sanityDocumentId: string | null }>;
  }>;
  const seededCourse = catalogBody.find((entry) => entry.course.slug === state.courseSlug);
  if (!seededCourse) throw new Error('Learner catalogue did not return the newly seeded course.');
  for (const lessonKey of [
    'textOnly',
    'videoOnly',
    'combined',
    'allContent',
  ] as LearnerLessonKey[]) {
    const seededLesson = state.lessons[lessonKey];
    if (
      !seededLesson ||
      !seededCourse.lessons.some((item) => item.slug === seededLesson.slug && item.sanityDocumentId)
    ) {
      throw new Error(`Learner catalogue is missing seeded lesson: ${lessonKey}.`);
    }
  }

  return state;
}

export type LearnerCatalogCourse = {
  course: { id: string; title: string; slug: string; description?: string | null };
  modules: Array<{ id: string; title: string; slug: string }>;
  lessons: Array<{
    id: string;
    title: string;
    slug: string;
    moduleId: string;
    sanityDocumentId: string | null;
  }>;
};

export async function getSeededLearnerCourse(api: APIRequestContext) {
  const state = readLearnerLifecycleState();
  const response = await api.get('/api/learner/catalog');
  if (!response.ok()) throw new Error(`Learner catalogue failed (${response.status()}).`);
  const catalog = (await response.json()) as LearnerCatalogCourse[];
  const course = catalog.find((entry) => entry.course.slug === state.courseSlug);
  if (!course)
    throw new Error(`Seeded learner course "${state.courseTitle}" is missing from the catalogue.`);
  return { state, course };
}

export async function getSeededLearnerLesson(api: APIRequestContext, lessonKey: LearnerLessonKey) {
  const { state, course } = await getSeededLearnerCourse(api);
  const lessonState = state.lessons[lessonKey];
  if (!lessonState) throw new Error(`Lifecycle state is missing lesson "${lessonKey}".`);
  const lesson = course.lessons.find((item) => item.slug === lessonState.slug);
  if (!lesson)
    throw new Error(`Seeded lesson "${lessonState.title}" is missing from the catalogue.`);
  const moduleData = course.modules.find((item) => item.id === lesson.moduleId);
  if (!moduleData) throw new Error(`Module for seeded lesson "${lessonState.title}" is missing.`);
  const query = new URLSearchParams({
    courseSlug: course.course.slug,
    moduleSlug: moduleData.slug,
  });
  const detailResponse = await api.get(
    `/api/learner/lessons/${encodeURIComponent(lesson.slug)}?${query}`
  );
  if (!detailResponse.ok()) {
    throw new Error(
      `Could not load seeded lesson "${lessonState.title}" (${detailResponse.status()}).`
    );
  }
  const detail = await detailResponse.json();
  return { state, lessonState, course, moduleData, lesson, detail };
}
