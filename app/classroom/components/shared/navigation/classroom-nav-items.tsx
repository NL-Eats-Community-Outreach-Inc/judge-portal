import { BookOpen, LayoutDashboard, MessageSquare, Users } from 'lucide-react';

import type { ClassroomRole } from '../classroom-layout-client';

export interface ClassroomNavItem {
  label: string;
  mobileLabel: string;
  href: string;
  icon: typeof LayoutDashboard;
  active: (path: string) => boolean;
}

/** Navigation destinations shared by the learner and teacher portals. */
export function getClassroomNavItems(role: ClassroomRole): ClassroomNavItem[] {
  const basePath = `/classroom/${role}`;
  const meetTheClassPath = `${basePath}/meet-the-class`;
  const discussionsPath = `${basePath}/discussions`;
  const discussionsItem: ClassroomNavItem = {
    label: 'Discussions',
    mobileLabel: 'Discuss',
    href: discussionsPath,
    icon: MessageSquare,
    active: (path) => path === discussionsPath || path.startsWith(`${discussionsPath}/`),
  };
  const meetTheClassItem: ClassroomNavItem = {
    label: 'Meet the Class',
    mobileLabel: 'Class',
    href: meetTheClassPath,
    icon: Users,
    active: (path) => path === meetTheClassPath || path.startsWith(`${meetTheClassPath}/`),
  };

  if (role === 'teacher') {
    return [
      {
        label: 'Your Courses',
        mobileLabel: 'Courses',
        href: basePath,
        icon: BookOpen,
        active: (path) => path === basePath || path.startsWith(`${basePath}/courses/`),
      },
      discussionsItem,
      meetTheClassItem,
    ];
  }

  return [
    {
      label: 'Dashboard',
      mobileLabel: 'Home',
      href: basePath,
      icon: LayoutDashboard,
      active: (path) => path === basePath,
    },
    {
      label: 'My Learning',
      mobileLabel: 'Learning',
      href: `${basePath}/courses`,
      icon: BookOpen,
      active: (path) => path === `${basePath}/courses` || path.startsWith(`${basePath}/courses/`),
    },
    discussionsItem,
    meetTheClassItem,
  ];
}
