import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ publicationId: string }> },
) {
  const { publicationId } = await context.params
  return dispatchApiAction(request, 'publications.get', {
    publication_id: publicationId,
  })
}
