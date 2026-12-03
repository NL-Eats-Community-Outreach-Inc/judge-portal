import 'server-only';

import { asc, eq, inArray } from 'drizzle-orm';

import { db } from '@/lib/db';
import { users, userRoles, userProfiles } from '@/lib/db/schema';

import type {
  ProfileRole,
  PublicProfile,
} from '@/app/classroom/components/shared/profile/profile-types';

export async function getClassMembers(): Promise<PublicProfile[]> {
  const rows = await db
    .select({
      userId: users.id,
      role: userRoles.role,
      displayName: userProfiles.displayName,
      avatarPath: userProfiles.avatarPath,
      bio: userProfiles.bio,
    })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
    .where(inArray(userRoles.role, ['learner', 'teacher']))
    .orderBy(asc(userProfiles.displayName));

  const members = new Map<string, PublicProfile>();

  for (const row of rows) {
    const role = row.role as ProfileRole;
    const existing = members.get(row.userId);

    if (existing) {
      if (!existing.roles.includes(role)) {
        existing.roles.push(role);
      }

      continue;
    }

    members.set(row.userId, {
      userId: row.userId,
      displayName: row.displayName ?? 'New user',
      avatarPath: row.avatarPath,
      bio: row.bio,
      roles: [role],
    });
  }

  return Array.from(members.values());
}
