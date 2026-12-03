export type CommentRole = 'learner' | 'teacher';

export interface CommentAuthor {
  userId: string;
  displayName: string;
  avatarPath: string | null;
  roles: CommentRole[];
}

export interface ClassroomComment {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
}

export interface CommentPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface CommentResponse {
  comments: ClassroomComment[];
  pagination: CommentPagination;
}

export type CommentSectionProps =
  | {
      type: 'course';
      courseSlug: string;
      currentUserId?: string;
      viewerRole: CommentRole;
    }
  | {
      type: 'lesson';
      courseSlug: string;
      moduleSlug: string;
      lessonSlug: string;
      currentUserId?: string;
      viewerRole: CommentRole;
    };
