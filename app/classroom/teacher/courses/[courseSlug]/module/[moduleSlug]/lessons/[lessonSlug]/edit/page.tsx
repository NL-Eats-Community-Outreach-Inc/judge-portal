import TeacherLessonEditor from '@/app/classroom/components/teacher/lesson-editor/TeacherLessonEditor';

interface TeacherLessonEditorPageProps {
  params: Promise<{
    courseSlug: string;
    moduleSlug: string;
    lessonSlug: string;
  }>;
}

export default async function TeacherLessonEditorPage({ params }: TeacherLessonEditorPageProps) {
  const { courseSlug, moduleSlug, lessonSlug } = await params;

  return (
    <TeacherLessonEditor courseSlug={courseSlug} moduleSlug={moduleSlug} lessonSlug={lessonSlug} />
  );
}
