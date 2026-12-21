import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const page = Number.parseInt(sp.get('page') || '1', 10)
  const pageSize = Number.parseInt(sp.get('page_size') || '20', 10)

  return dispatchApiAction(request, 'history.list', {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    page_size: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(pageSize, 50) : 20,
  })
}

export async function DELETE(request: NextRequest) {
  const articleId = request.nextUrl.searchParams.get('article_id')
  if (articleId) {
    return dispatchApiAction(request, 'history.remove', {
      article_id: articleId,
    })
  }
  return dispatchApiAction(request, 'history.clear', {})
}
