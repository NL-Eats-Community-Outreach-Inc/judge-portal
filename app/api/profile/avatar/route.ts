import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';

import { authServer } from '@/lib/auth';
import { db } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';
import { createClient } from '@/lib/supabase/server';
import { handleRouteError, sendApiError } from '@/lib/utils/api-errors';
import { consumeProfileUpdate } from '@/app/classroom/components/shared/profile/consume-profile-update';

const BUCKET = 'avatars';
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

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

function isOwnedAvatar(path: string | null, userId: string) {
  return !!path && path.startsWith(`${userId}/`);
}

// POST /api/profile/avatar
export async function POST(request: Request) {
  try {
    const user = await authServer.requireAuth();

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

    const formData = await request.formData();
    const file = formData.get('avatar');

    if (!(file instanceof File)) {
      return sendApiError(400, 'MISSING_AVATAR', 'Please provide an avatar image');
    }

    if (file.size === 0) {
      return sendApiError(400, 'EMPTY_FILE', 'The uploaded image is empty');
    }

    if (file.size > MAX_FILE_SIZE) {
      return sendApiError(413, 'FILE_TOO_LARGE', 'Avatar images must be 5 MB or smaller');
    }

    const extension = ALLOWED_TYPES[file.type];

    if (!extension) {
      return sendApiError(
        415,
        'UNSUPPORTED_FILE_TYPE',
        'Only JPEG, PNG, and WebP images are supported'
      );
    }

    const supabase = await createClient();
    const profile = await getOrCreateProfile(user.id);

    if (!profile) {
      return sendApiError(500, 'PROFILE_ERROR', 'Could not retrieve your profile');
    }

    const newPath = `${user.id}/${randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(newPath, file, {
      contentType: file.type,
      upsert: false,
    });

    if (uploadError) {
      console.error('Avatar upload failed:', uploadError.message);
      return sendApiError(500, 'AVATAR_UPLOAD_FAILED', 'Could not upload avatar');
    }

    const [updated] = await db
      .update(userProfiles)
      .set({ avatarPath: newPath })
      .where(eq(userProfiles.userId, user.id))
      .returning();

    if (!updated) {
      await supabase.storage.from(BUCKET).remove([newPath]);
      return sendApiError(500, 'PROFILE_UPDATE_FAILED', 'Could not update your profile');
    }

    // Remove the previous avatar after the new one is saved.
    if (isOwnedAvatar(profile.avatarPath, user.id)) {
      const { error: deleteError } = await supabase.storage
        .from(BUCKET)
        .remove([profile.avatarPath!]);

      if (deleteError) {
        console.error('Old avatar cleanup failed:', deleteError.message);
      }
    }

    const { data: publicUrl } = supabase.storage.from(BUCKET).getPublicUrl(newPath);

    return NextResponse.json({
      profile: updated,
      avatarUrl: publicUrl.publicUrl,
    });
  } catch (error) {
    return handleRouteError(error, 'POST /api/profile/avatar');
  }
}

// DELETE /api/profile/avatar
export async function DELETE() {
  try {
    const user = await authServer.requireAuth();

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

    const supabase = await createClient();
    const profile = await getOrCreateProfile(user.id);

    if (!profile) {
      return sendApiError(500, 'PROFILE_ERROR', 'Could not retrieve your profile');
    }

    if (!profile.avatarPath) {
      return NextResponse.json({
        message: 'No custom avatar to remove',
        profile,
      });
    }

    if (!isOwnedAvatar(profile.avatarPath, user.id)) {
      return sendApiError(403, 'FORBIDDEN', 'You cannot delete this avatar');
    }

    const oldPath = profile.avatarPath;

    const [updated] = await db
      .update(userProfiles)
      .set({ avatarPath: null })
      .where(eq(userProfiles.userId, user.id))
      .returning();

    if (!updated) {
      return sendApiError(500, 'PROFILE_UPDATE_FAILED', 'Could not update your profile');
    }

    const { error: deleteError } = await supabase.storage.from(BUCKET).remove([oldPath]);

    if (deleteError) {
      console.error('Avatar deletion failed:', deleteError.message);
    }

    return NextResponse.json({
      message: 'Avatar removed successfully',
      profile: updated,
    });
  } catch (error) {
    return handleRouteError(error, 'DELETE /api/profile/avatar');
  }
}
