import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { createApiAnonClient } from '@/lib/api/supabaseGateway'
import { jsonWithCors, oauthCorsHeaders } from '@/lib/mcp/security'

export const dynamic = 'force-dynamic'

async function parseTokenBody(request: NextRequest): Promise<Record<string, string> | null> {
  const ct = (request.headers.get('content-type') || '').toLowerCase()
  const raw = await request.text()
  if (!raw.trim()) return {}

  if (ct.includes('application/json')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      const out: Record<string, string> = {}
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v
      }
      return out
    } catch {
      return null
    }
  }

  const params = new URLSearchParams(raw)
  const out: Record<string, string> = {}
  params.forEach((v, k) => {
    out[k] = v
  })
  return out
}

export async function POST(request: NextRequest) {
  const body = await parseTokenBody(request)
  if (!body) {
    return jsonWithCors(
      { error: 'invalid_request', error_description: 'Malformed token request body.' },
      400,
    )
  }

  const grantType = (body.grant_type || '').trim()
  const clientId = (body.client_id || '').trim()
  const rawSecret = (body.client_secret || '').trim()
  const secretHash = rawSecret
    ? crypto.createHash('sha256').update(rawSecret, 'utf8').digest('hex')
    : undefined

  const supabase = createApiAnonClient()
  if (!supabase) {
    return jsonWithCors(
      { error: 'server_error', error_description: 'Supabase is not configured.' },
      500,
    )
  }

  if (grantType === 'authorization_code') {
    const code = (body.code || '').trim()
    const redirectUri = (body.redirect_uri || '').trim()
    const codeVerifier = (body.code_verifier || '').trim()
    const resource = (body.resource || '').trim() || undefined

    const { data, error } = await supabase.rpc('oauth_exchange_code', {
      p_code: code,
      p_client_id: clientId,
      p_redirect_uri: redirectUri,
      p_code_verifier: codeVerifier,
      p_client_secret_hash: secretHash,
      p_resource: resource,
    })

    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      return jsonWithCors(
        { error: 'server_error', error_description: 'Unable to exchange authorization code.' },
        500,
      )
    }

    const res = data as Record<string, unknown>
    if (!res.ok) {
      return jsonWithCors(
        {
          error: typeof res.error === 'string' ? res.error : 'invalid_grant',
          error_description:
            typeof res.error_description === 'string' ? res.error_description : 'Code exchange failed.',
        },
        400,
      )
    }

    return jsonWithCors({
      access_token: res.access_token,
      refresh_token: res.refresh_token,
      token_type: res.token_type,
      expires_in: res.expires_in,
      scope: res.scope,
    })
  }

  if (grantType === 'refresh_token') {
    const refreshToken = (body.refresh_token || '').trim()
    const { data, error } = await supabase.rpc('oauth_refresh_token', {
      p_refresh_token: refreshToken,
      p_client_id: clientId || undefined,
      p_client_secret_hash: secretHash,
    })

    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      return jsonWithCors(
        { error: 'server_error', error_description: 'Unable to refresh OAuth token.' },
        500,
      )
    }

    const res = data as Record<string, unknown>
    if (!res.ok) {
      return jsonWithCors(
        {
          error: typeof res.error === 'string' ? res.error : 'invalid_grant',
          error_description:
            typeof res.error_description === 'string' ? res.error_description : 'Token refresh failed.',
        },
        400,
      )
    }

    return jsonWithCors({
      access_token: res.access_token,
      refresh_token: res.refresh_token,
      token_type: res.token_type,
      expires_in: res.expires_in,
      scope: res.scope,
    })
  }

  return jsonWithCors(
    {
      error: 'unsupported_grant_type',
      error_description: 'Supported grant types: authorization_code, refresh_token.',
    },
    400,
  )
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: oauthCorsHeaders() })
}
