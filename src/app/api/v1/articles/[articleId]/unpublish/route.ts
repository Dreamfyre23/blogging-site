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

  const result = await callApiGateway(auth.token, 'articles.unpublish', {
    ...auth.ctx,
    article_id: articleId,
    request_hash: hashRequestPayload(parsed.raw),
  })

  if (result.ok && !result.replayed) {
    await emitWebhookEvent({
      id: crypto.randomUUID(),
      type: 'article.unpublished',
      occurred_at: new Date().toISOString(),
      data: {
        article_id: articleId,
        status: 'draft',
      },
    })
  }

  return gatewayToResponse(result, auth.ctx.request_id)
}
