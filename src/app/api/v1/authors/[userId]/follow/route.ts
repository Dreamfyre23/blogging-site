import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  const { userId } = await context.params
  return dispatchApiAction(request, 'follows.follow_author', {
    user_id: userId,
  })
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  const { userId } = await context.params
  return dispatchApiAction(request, 'follows.unfollow_author', {
    user_id: userId,
  })
}
