import type { NextRequest } from 'next/server'
import { createApiAnonClient } from '@/lib/api/supabaseGateway'
import { jsonWithCors, oauthCorsHeaders } from '@/lib/mcp/security'

export const dynamic = 'force-dynamic'

/**
 * RFC 7009 OAuth 2.0 Token Revocation endpoint.
 */
export async function POST(request: NextRequest) {
  const ct = (request.headers.get('content-type') || '').toLowerCase()
  const raw = await request.text()
  let token = ''

  if (raw.trim()) {
    if (ct.includes('application/json')) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>
        if (typeof parsed.token === 'string') token = parsed.token.trim()
      } catch {
        return jsonWithCors({ error: 'invalid_request' }, 400)
      }
    } else {
      const params = new URLSearchParams(raw)
      token = (params.get('token') || '').trim()
    }
  }

  if (token) {
    const supabase = createApiAnonClient()
    if (supabase) {
      await supabase.rpc('oauth_revoke_token', { p_token: token })
    }
  }

  // RFC 7009 requires HTTP 200 regardless of whether the token existed
  return jsonWithCors({ revoked: true }, 200)
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: oauthCorsHeaders() })
}
