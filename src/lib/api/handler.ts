import type { NextRequest } from 'next/server'
import { buildRequestContext, extractBearerToken } from '@/lib/api/authentication/tokens'
import { apiError, gatewayToResponse } from '@/lib/api/responses/envelope'
import { callApiGateway, type GatewayResult } from '@/lib/api/supabaseGateway'

export async function requireApiToken(request: NextRequest) {
  const ctx = buildRequestContext(request)
  const token = extractBearerToken(request)

  if (token === null) {
    return {
      ok: false as const,
      response: apiError('UNAUTHORIZED', 'Missing Authorization: Bearer <token> header.', {
        status: 401,
        requestId: ctx.request_id,
      }),
    }
  }

  if (token === '') {
    return {
      ok: false as const,
      response: apiError('UNAUTHORIZED', 'Malformed API token format.', {
        status: 401,
        requestId: ctx.request_id,
      }),
    }
  }

  return { ok: true as const, token, ctx }
}

export async function dispatchApiAction(
  request: NextRequest,
  action: string,
  payload: Record<string, unknown> = {},
  options?: {
    onSuccess?: (result: GatewayResult) => Promise<void> | void
  },
) {
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const result = await callApiGateway(auth.token, action, {
    ...auth.ctx,
    ...payload,
  })

  if (result.ok && !result.replayed && options?.onSuccess) {
    await options.onSuccess(result)
  }

  return gatewayToResponse(result, auth.ctx.request_id)
}
