import type { NextRequest } from 'next/server'
import { dispatchApiAction, requireApiToken } from '@/lib/api/handler'
import { apiError } from '@/lib/api/responses/envelope'
import { parseJsonBody } from '@/lib/api/validation/requests'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const page = Number.parseInt(sp.get('page') || '1', 10)
  const pageSize = Number.parseInt(sp.get('page_size') || '20', 10)

  return dispatchApiAction(request, 'bookmarks.list', {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    page_size: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(pageSize, 50) : 20,
  })
}

export async function POST(request: NextRequest) {
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) {
    return apiError(parsed.code, parsed.message, {
      status: parsed.status,
      requestId: auth.ctx.request_id,
    })
  }

  return dispatchApiAction(request, 'bookmarks.add', {
    article_id: parsed.body.article_id ?? null,
  })
}

export async function DELETE(request: NextRequest) {
  const spArticleId = request.nextUrl.searchParams.get('article_id')
  if (spArticleId) {
    return dispatchApiAction(request, 'bookmarks.remove', {
      article_id: spArticleId,
    })
  }

  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) {
    return apiError(parsed.code, parsed.message, {
      status: parsed.status,
      requestId: auth.ctx.request_id,
    })
  }

  return dispatchApiAction(request, 'bookmarks.remove', {
    article_id: parsed.body.article_id ?? null,
  })
}
