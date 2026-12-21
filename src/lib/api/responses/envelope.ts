import { NextResponse } from 'next/server'
import type { GatewayPagination, GatewayRateLimit, GatewayResult } from '@/lib/api/supabaseGateway'

export interface ApiMeta {
  request_id: string
  pagination?: GatewayPagination
  replayed?: boolean
  [key: string]: unknown
}

function applyCommonHeaders(
  headers: Headers,
  requestId: string,
  rateLimit?: GatewayRateLimit,
  replayed?: boolean,
) {
  headers.set('X-Request-Id', requestId)
  headers.set('Cache-Control', 'no-store')
  if (replayed) {
    headers.set('X-Idempotent-Replay', 'true')
  }
  if (rateLimit) {
    headers.set('X-RateLimit-Limit', String(rateLimit.limit))
    headers.set('X-RateLimit-Remaining', String(rateLimit.remaining))
    headers.set('X-RateLimit-Reset', String(rateLimit.reset))
    if (!rateLimit.allowed) {
      const retryAfter = Math.max(1, rateLimit.reset - Math.floor(Date.now() / 1000))
      headers.set('Retry-After', String(retryAfter))
    }
  }
}

export function apiSuccess<T>(
  data: T,
  options: {
    status?: number
    requestId: string
    pagination?: GatewayPagination
    rateLimit?: GatewayRateLimit
    replayed?: boolean
    extraMeta?: Record<string, unknown>
  },
) {
  const meta: ApiMeta = {
    request_id: options.requestId,
    ...(options.pagination ? { pagination: options.pagination } : {}),
    ...(options.replayed ? { replayed: true } : {}),
    ...(options.extraMeta ?? {}),
  }

  const res = NextResponse.json(
    {
      success: true,
      data,
      meta,
    },
    { status: options.status ?? 200 },
  )

  applyCommonHeaders(res.headers, options.requestId, options.rateLimit, options.replayed)
  return res
}

export function apiError(
  code: string,
  message: string,
  options: {
    status: number
    requestId: string
    rateLimit?: GatewayRateLimit
    details?: Record<string, unknown>
  },
) {
  const res = NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        ...(options.details ? { details: options.details } : {}),
      },
      meta: {
        request_id: options.requestId,
      },
    },
    { status: options.status },
  )

  applyCommonHeaders(res.headers, options.requestId, options.rateLimit)
  return res
}

export function apiNoContent(requestId: string, rateLimit?: GatewayRateLimit, replayed?: boolean) {
  const res = new NextResponse(null, { status: 204 })
  applyCommonHeaders(res.headers, requestId, rateLimit, replayed)
  return res
}

export function gatewayToResponse(result: GatewayResult, requestId: string) {
  if (!result.ok) {
    return apiError(
      result.error_code || 'INTERNAL_ERROR',
      result.error_message || 'Request failed.',
      {
        status: result.status || 500,
        requestId,
        rateLimit: result.rate_limit,
      },
    )
  }

  if (result.status === 204) {
    return apiNoContent(requestId, result.rate_limit, result.replayed)
  }

  return apiSuccess(result.data, {
    status: result.status || 200,
    requestId,
    pagination: result.pagination,
    rateLimit: result.rate_limit,
    replayed: result.replayed,
  })
}
