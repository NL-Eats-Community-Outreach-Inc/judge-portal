import { authServer } from '@/lib/auth';
import { DiscussionsPage } from '@/app/classroom/components/shared/discussions/discussions-page';

export default async function LearnerDiscussionsPage() {
  const user = await authServer.requireAnyRole(['learner']);
  return <DiscussionsPage role="learner" currentUserId={user.id} />;
}
