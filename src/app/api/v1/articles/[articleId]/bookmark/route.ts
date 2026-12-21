import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  return dispatchApiAction(request, 'bookmarks.add', {
    article_id: articleId,
  })
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  return dispatchApiAction(request, 'bookmarks.remove', {
    article_id: articleId,
  })
}
