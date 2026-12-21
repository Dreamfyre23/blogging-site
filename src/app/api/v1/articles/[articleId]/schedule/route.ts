import type { NextRequest } from 'next/server'
import { requireApiToken } from '@/lib/api/handler'
import { apiError, gatewayToResponse } from '@/lib/api/responses/envelope'
import { callApiGateway } from '@/lib/api/supabaseGateway'
import { hashRequestPayload, parseJsonBody } from '@/lib/api/validation/requests'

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

  const result = await callApiGateway(auth.token, 'articles.schedule', {
    ...auth.ctx,
    ...parsed.body,
    article_id: articleId,
    request_hash: hashRequestPayload(parsed.raw),
  })

  return gatewayToResponse(result, auth.ctx.request_id)
}
