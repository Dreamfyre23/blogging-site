import type { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { requireApiToken } from '@/lib/api/handler'
import { apiError, gatewayToResponse } from '@/lib/api/responses/envelope'
import { callApiGateway } from '@/lib/api/supabaseGateway'
import { hashRequestPayload, parseJsonBody } from '@/lib/api/validation/requests'
import { emitWebhookEvent } from '@/lib/api/webhooks/types'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const parsed = await parseJsonBody(request, 64 * 1024)
  if (!parsed.ok) {
    return apiError(parsed.code, parsed.message, {
      status: parsed.status,
      requestId: auth.ctx.request_id,
    })
  }

  const result = await callApiGateway(auth.token, 'articles.publish', {
    ...auth.ctx,
    ...parsed.body,
    article_id: articleId,
    request_hash: hashRequestPayload(parsed.raw),
  })

  if (result.ok && !result.replayed && result.data && typeof result.data === 'object') {
    const art = result.data as Record<string, unknown>
    await emitWebhookEvent({
      id: crypto.randomUUID(),
      type: 'article.published',
      occurred_at: new Date().toISOString(),
      data: {
        article_id: articleId,
        publication_id: typeof art.publication_id === 'string' ? art.publication_id : null,
        status: 'published',
        canonical_path: typeof art.canonical_path === 'string' ? art.canonical_path : undefined,
      },
    })
  }

  return gatewayToResponse(result, auth.ctx.request_id)
}
