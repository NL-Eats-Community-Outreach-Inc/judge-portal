import { lt, sql } from 'drizzle-orm';

import { db } from '@/lib/db';
import { profileUpdateLimits } from '@/lib/db/schema';

export const DAILY_PROFILE_UPDATE_LIMIT = 5;

export async function consumeProfileUpdate(userId: string) {
  const today = new Date().toISOString().slice(0, 10);

  const [result] = await db
    .insert(profileUpdateLimits)
    .values({
      userId,
      usageDate: today,
      updateCount: 1,
    })
    .onConflictDoUpdate({
      target: [profileUpdateLimits.userId, profileUpdateLimits.usageDate],
      set: {
        updateCount: sql`${profileUpdateLimits.updateCount} + 1`,
      },
      where: lt(profileUpdateLimits.updateCount, DAILY_PROFILE_UPDATE_LIMIT),
    })
    .returning({
      updateCount: profileUpdateLimits.updateCount,
    });

  if (!result) {
    return {
      allowed: false,
      remaining: 0,
      limit: DAILY_PROFILE_UPDATE_LIMIT,
    };
  }

  return {
    allowed: true,
    remaining: DAILY_PROFILE_UPDATE_LIMIT - result.updateCount,
    limit: DAILY_PROFILE_UPDATE_LIMIT,
  };
}
