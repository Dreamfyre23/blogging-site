import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ publicationId: string }> },
) {
  const { publicationId } = await context.params
  return dispatchApiAction(request, 'follows.follow_publication', {
    publication_id: publicationId,
  })
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ publicationId: string }> },
) {
  const { publicationId } = await context.params
  return dispatchApiAction(request, 'follows.unfollow_publication', {
    publication_id: publicationId,
  })
}
