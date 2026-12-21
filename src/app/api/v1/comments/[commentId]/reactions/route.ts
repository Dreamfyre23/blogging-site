import type { NextRequest } from 'next/server'
import { dispatchApiAction, requireApiToken } from '@/lib/api/handler'
import { apiError } from '@/lib/api/responses/envelope'
import { parseJsonBody } from '@/lib/api/validation/requests'

export const dynamic = 'force-dynamic'

async function handleReact(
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

  return dispatchApiAction(request, 'comments.react', {
    comment_id: commentId,
    reaction_type: parsed.body.reaction_type ?? 'like',
  })
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ commentId: string }> },
) {
  return handleReact(request, context)
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ commentId: string }> },
) {
  return handleReact(request, context)
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ commentId: string }> },
) {
  const { commentId } = await context.params
  return dispatchApiAction(request, 'comments.react', {
    comment_id: commentId,
    reaction_type: 'none',
  })
}
