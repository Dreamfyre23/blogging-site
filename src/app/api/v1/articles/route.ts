import type { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { dispatchApiAction, requireApiToken } from '@/lib/api/handler'
import { apiError, gatewayToResponse } from '@/lib/api/responses/envelope'
import { callApiGateway } from '@/lib/api/supabaseGateway'
import { hashRequestPayload, parseJsonBody } from '@/lib/api/validation/requests'
import { emitWebhookEvent } from '@/lib/api/webhooks/types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const page = Number.parseInt(sp.get('page') || '1', 10)
  const pageSize = Number.parseInt(sp.get('page_size') || '20', 10)

  return dispatchApiAction(request, 'articles.list', {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    page_size: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(pageSize, 50) : 20,
    status: sp.get('status') || null,
    publication_id: sp.get('publication_id') || null,
    search: sp.get('search') || null,
    sort: sp.get('sort') || 'updated_desc',
    from_date: sp.get('from_date') || null,
    to_date: sp.get('to_date') || null,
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

  // Strip client-supplied author_id defensively (Postgres also always derives author_id from token)
  const { author_id: _ignoredAuthorId, ...safeBody } = parsed.body
  void _ignoredAuthorId

  const result = await callApiGateway(auth.token, 'articles.create', {
    ...auth.ctx,
    ...safeBody,
    request_hash: hashRequestPayload(parsed.raw),
  })

  if (result.ok && !result.replayed && result.data && typeof result.data === 'object') {
    const art = result.data as Record<string, unknown>
    await emitWebhookEvent({
      id: crypto.randomUUID(),
      type: 'article.created',
      occurred_at: new Date().toISOString(),
      data: {
        article_id: typeof art.id === 'string' ? art.id : undefined,
        publication_id: typeof art.publication_id === 'string' ? art.publication_id : null,
        status: typeof art.status === 'string' ? art.status : undefined,
        canonical_path: typeof art.canonical_path === 'string' ? art.canonical_path : undefined,
      },
    })
  }

  return gatewayToResponse(result, auth.ctx.request_id)
}
