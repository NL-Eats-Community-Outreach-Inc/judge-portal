import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';

export type LearnerLessonKey = 'textOnly' | 'videoOnly' | 'combined' | 'allContent';

export type LearnerSeedLesson = {
  title: string;
  slug: string;
  id: string;
  textContent?: string;
  videoTitle?: string;
  imageAlt?: string;
  imageCaption?: string;
  fileTitle?: string;
  fileDescription?: string;
  fileContent?: string;
};

export type LearnerLifecycleState = {
  courseTitle: string;
  courseSlug: string;
  courseDescription: string;
  moduleTitle: string;
  moduleSlug: string;
  videoAssetId: string;
  imageAssetId?: string;
  fileAssetId?: string;
  lessons: Partial<Record<LearnerLessonKey, LearnerSeedLesson>>;
};

const statePath = path.join(process.cwd(), 'test-results', 'classroom-learner-lifecycle.json');

export function writeLearnerLifecycleState(state: LearnerLifecycleState) {
  mkdirSync(path.dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
}

export function readLearnerLifecycleState(): LearnerLifecycleState {
  if (!existsSync(statePath)) {
    throw new Error(
      `Learner lifecycle state was not found at ${statePath}. Run the classroom-learner-setup project first.`
    );
  }
  return JSON.parse(readFileSync(statePath, 'utf8')) as LearnerLifecycleState;
}

export function hasLearnerLifecycleState() {
  return existsSync(statePath);
}

export function deleteLearnerLifecycleState() {
  if (existsSync(statePath)) unlinkSync(statePath);
}
