import type { NextRequest } from 'next/server'
import { dispatchApiAction, requireApiToken } from '@/lib/api/handler'
import { apiError } from '@/lib/api/responses/envelope'
import { parseJsonBody } from '@/lib/api/validation/requests'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  const sp = request.nextUrl.searchParams
  const page = Number.parseInt(sp.get('page') || '1', 10)
  const pageSize = Number.parseInt(sp.get('page_size') || '20', 10)

  return dispatchApiAction(request, 'comments.list', {
    article_id: articleId,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    page_size: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(pageSize, 50) : 20,
  })
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) {
    return apiError(parsed.code, parsed.message, {
      status: parsed.status,
      requestId: auth.ctx.request_id,
    })
  }

  return dispatchApiAction(request, 'comments.create', {
    article_id: articleId,
    parent_id: parsed.body.parent_id ?? null,
    content: parsed.body.content ?? '',
  })
}
