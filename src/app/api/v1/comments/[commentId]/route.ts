import type { NextRequest } from 'next/server'
import { dispatchApiAction, requireApiToken } from '@/lib/api/handler'
import { apiError } from '@/lib/api/responses/envelope'
import { parseJsonBody } from '@/lib/api/validation/requests'

export const dynamic = 'force-dynamic'

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ commentId: string }> },
) {
  const { commentId } = await context.params
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const parsed = await parseJsonBody(request)
  if (!parsed.ok) {
    return apiError(parsed.code, parsed.message, {
      status: parsed.status,
      requestId: auth.ctx.request_id,
    })
  }

  if ('status' in parsed.body && !('content' in parsed.body)) {
    return dispatchApiAction(request, 'comments.moderate', {
      comment_id: commentId,
      status: parsed.body.status,
    })
  }

  return dispatchApiAction(request, 'comments.update', {
    comment_id: commentId,
    content: parsed.body.content ?? '',
  })
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ commentId: string }> },
) {
  const { commentId } = await context.params
  return dispatchApiAction(request, 'comments.delete', {
    comment_id: commentId,
  })
}
