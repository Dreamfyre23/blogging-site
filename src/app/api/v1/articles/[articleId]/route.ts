import type { NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { dispatchApiAction, requireApiToken } from '@/lib/api/handler'
import { parseArticleRequestWithMedia } from '@/lib/api/mediaUpload'
import { apiError, gatewayToResponse } from '@/lib/api/responses/envelope'
import { callApiGateway } from '@/lib/api/supabaseGateway'
import { emitWebhookEvent } from '@/lib/api/webhooks/types'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  return dispatchApiAction(request, 'articles.get', {
    article_id: articleId,
  })
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const parsed = await parseArticleRequestWithMedia({
    request,
    token: auth.token,
    ctx: auth.ctx,
    mode: 'update',
    logPath: `/api/v1/articles/${articleId}`,
  })
  if (!parsed.ok) {
    return apiError(parsed.code, parsed.message, {
      status: parsed.status,
      requestId: auth.ctx.request_id,
      rateLimit: parsed.rateLimit,
    })
  }

  const result = await callApiGateway(auth.token, 'articles.update', {
    ...auth.ctx,
    ...parsed.body,
    article_id: articleId,
    request_hash: parsed.requestHash,
  })

  if (result.ok && !result.replayed && result.data && typeof result.data === 'object') {
    const art = result.data as Record<string, unknown>
    await emitWebhookEvent({
      id: crypto.randomUUID(),
      type: 'article.updated',
      occurred_at: new Date().toISOString(),
      data: {
        article_id: typeof art.id === 'string' ? art.id : articleId,
        publication_id: typeof art.publication_id === 'string' ? art.publication_id : null,
        status: typeof art.status === 'string' ? art.status : undefined,
        canonical_path: typeof art.canonical_path === 'string' ? art.canonical_path : undefined,
      },
    })
  }

  return gatewayToResponse(result, auth.ctx.request_id)
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ articleId: string }> },
) {
  const { articleId } = await context.params
  return dispatchApiAction(
    request,
    'articles.delete',
    { article_id: articleId },
    {
      onSuccess: async () => {
        await emitWebhookEvent({
          id: crypto.randomUUID(),
          type: 'article.deleted',
          occurred_at: new Date().toISOString(),
          data: { article_id: articleId },
        })
      },
    },
  )
}
