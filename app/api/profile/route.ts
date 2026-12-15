import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import { consumeProfileUpdate } from '@/app/classroom/components/shared/profile/consume-profile-update';

async function getOrCreateProfile(userId: string) {
  await db
    .insert(userProfiles)
    .values({ userId })
    .onConflictDoNothing({ target: userProfiles.userId });

  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  return profile ?? null;
}

// GET /api/profile
export async function GET() {
  try {
    const user = await authServer.requireAuth();
    const profile = await getOrCreateProfile(user.id);

    if (!profile) {
      return sendApiError(500, 'PROFILE_ERROR', 'Could not retrieve your profile');
    }

    return NextResponse.json({ profile });
  } catch (error) {
    return handleRouteError(error, 'GET /api/profile');
  }
}

// PATCH /api/profile
export async function PATCH(request: Request) {
  try {
    const user = await authServer.requireAuth();

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return sendApiError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(400, 'BAD_REQUEST', 'Invalid request body');
    }

    const data = body as Record<string, unknown>;
    const allowedFields = ['displayName', 'bio'];

    if (Object.keys(data).some((key) => !allowedFields.includes(key))) {
      return sendApiError(400, 'BAD_REQUEST', 'Only displayName and bio can be updated');
    }

    const updates: {
      displayName?: string;
      bio?: string | null;
    } = {};

    if ('displayName' in data) {
      if (typeof data.displayName !== 'string') {
        return sendApiError(422, 'VALIDATION_ERROR', 'Display name must be a string');
      }

      const displayName = data.displayName.trim();

      if (!displayName || displayName.length > 40) {
        return sendApiError(
          422,
          'VALIDATION_ERROR',
          'Display name must be between 1 and 40 characters'
        );
      }

      updates.displayName = displayName;
    }

    if ('bio' in data) {
      if (data.bio !== null && typeof data.bio !== 'string') {
        return sendApiError(422, 'VALIDATION_ERROR', 'Bio must be a string or null');
      }

      const bio = typeof data.bio === 'string' ? data.bio.trim() : null;

      if (bio !== null && bio.length > 160) {
        return sendApiError(422, 'VALIDATION_ERROR', 'Bio must be 160 characters or fewer');
      }

      updates.bio = bio || null;
    }

    if (Object.keys(updates).length === 0) {
      return sendApiError(400, 'BAD_REQUEST', 'Provide at least one field to update');
    }

    const quota = await consumeProfileUpdate(user.id);

    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: 'PROFILE_UPDATE_LIMIT_REACHED',
          message: 'You have reached your daily profile update limit. Please try again tomorrow.',
          limit: quota.limit,
          remaining: 0,
        },
        { status: 429 }
      );
    }

    await getOrCreateProfile(user.id);

    const [updated] = await db
      .update(userProfiles)
      .set(updates)
      .where(eq(userProfiles.userId, user.id))
      .returning();

    if (!updated) {
      return sendApiError(500, 'PROFILE_UPDATE_FAILED', 'Could not update your profile');
    }

    return NextResponse.json({ profile: updated });
  } catch (error) {
    return handleRouteError(error, 'PATCH /api/profile');
  }
}
