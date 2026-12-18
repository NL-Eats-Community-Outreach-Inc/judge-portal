import { redirect } from 'next/navigation';
import { authServer } from '@/lib/auth';
import { DiscussionsPage } from '@/app/classroom/components/shared/discussions/discussions-page';

export default async function TeacherDiscussionsPage() {
  const user = await authServer.getUser();
  if (!user) redirect('/auth/login');
  if (user.role !== 'teacher') redirect('/classroom');
  await authServer.requireTeacher();
  return <DiscussionsPage role="teacher" currentUserId={user.id} />;
}
