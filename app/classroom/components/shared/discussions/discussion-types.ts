export type DiscussionRole = 'learner' | 'teacher';

export interface DiscussionAuthor {
  userId: string;
  role: DiscussionRole;
  displayName: string;
  avatarPath: string | null;
}

export interface ClassroomDiscussion {
  id: string;
  cohortId: string;
  content: string;
  isPinned: boolean;
  isAnnouncement: boolean;
  createdAt: string;
  updatedAt: string;
  author: DiscussionAuthor;
  replyCount: number;
}

export interface DiscussionReply {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: DiscussionAuthor;
}

export interface DiscussionFeedResponse {
  discussions: ClassroomDiscussion[];
  pinnedCount: number;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface DiscussionDetailResponse {
  discussion: {
    id: string;
    cohortId: string;
    content: string;
    isPinned: boolean;
    isAnnouncement: boolean;
    createdAt: string;
    updatedAt: string;
    author: DiscussionAuthor;
  };
  replies: DiscussionReply[];
}

export interface DiscussionSectionProps {
  role: DiscussionRole;
  currentUserId: string;
}
