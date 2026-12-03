import { createClient as createServerClient } from '@/lib/supabase/server';
import { db } from '@/lib/db';
import { users, userRoles } from '@/lib/db/schema';
import { and, eq } from 'drizzle-orm';
import type { User } from '@supabase/supabase-js';

export type UserRole = 'super_admin' | 'admin' | 'judge' | 'participant' | 'learner' | 'teacher';

// Export invitation utilities
export * from './invitation';

export interface UserWithRole extends User {
  role?: UserRole;
  organizationId?: string | null;
}

// Server-side authentication utilities
export const authServer = {
  async getUser() {
    const supabase = await createServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    // Get user role and org from our users table
    const userRecord = await db
      .select({ role: users.role, organizationId: users.organizationId })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    return {
      ...user,
      role: userRecord[0]?.role as UserRole,
      organizationId: userRecord[0]?.organizationId as string | null,
    };
  },

  async requireAuth() {
    const user = await this.getUser();
    if (!user) {
      throw new Error('Authentication required');
    }
    return user;
  },

  async requireRole(requiredRole: UserRole) {
    const user = await this.requireAuth();

    if (user.role !== requiredRole) {
      throw new Error(`${requiredRole} role required`);
    }

    const [assignment] = await db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(and(eq(userRoles.userId, user.id), eq(userRoles.role, requiredRole)))
      .limit(1);

    if (!assignment) {
      throw new Error(`${requiredRole} role assignment required`);
    }

    return user;
  },

  async requireAnyRole(requiredRoles: UserRole[]) {
    const user = await this.requireAuth();

    // Check the user's currently active role.
    if (!user.role || !requiredRoles.includes(user.role)) {
      throw new Error(`One of these roles is required: ${requiredRoles.join(', ')}`);
    }

    // Verify that the active role is actually assigned to this user.
    const [assignment] = await db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(and(eq(userRoles.userId, user.id), eq(userRoles.role, user.role)))
      .limit(1);

    if (!assignment) {
      throw new Error('Matching role assignment required');
    }

    return user;
  },

  async requireAdmin() {
    return await this.requireRole('admin');
  },

  async requireJudge() {
    return await this.requireRole('judge');
  },

  async requireSuperAdmin() {
    return await this.requireRole('super_admin');
  },

  async requireParticipant() {
    return await this.requireRole('participant');
  },

  async requireLearner() {
    return await this.requireRole('learner');
  },

  async requireTeacher() {
    return await this.requireRole('teacher');
  },
};
