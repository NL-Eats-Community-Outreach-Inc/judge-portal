import { NextResponse } from 'next/server';

import { authServer } from '@/lib/auth';
import { getClassMembers } from '@/lib/classroom/get-class-members';

export async function GET() {
  try {
    await authServer.requireAnyRole(['learner', 'teacher']);

    const members = await getClassMembers();

    return NextResponse.json({ members });
  } catch (error) {
    console.error('Failed to load classroom members:', error);

    const message = error instanceof Error ? error.message : 'Failed to load classroom members.';

    if (message === 'Authentication required') {
      return NextResponse.json({ message }, { status: 401 });
    }

    if (
      message.includes('role required') ||
      message.includes('role assignment required') ||
      message.includes('Matching role assignment required')
    ) {
      return NextResponse.json({ message }, { status: 403 });
    }

    return NextResponse.json({ message: 'Unable to load classroom members.' }, { status: 500 });
  }
}
