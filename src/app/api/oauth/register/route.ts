import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { createApiAnonClient } from '@/lib/api/supabaseGateway'
import { parseJsonBody } from '@/lib/api/validation/requests'
import { jsonWithCors, oauthCorsHeaders } from '@/lib/mcp/security'

export const dynamic = 'force-dynamic'

/**
 * RFC 7591 OAuth 2.1 Dynamic Client Registration endpoint for MCP clients.
 */
export async function POST(request: NextRequest) {
  const parsed = await parseJsonBody(request, 32 * 1024)
  if (!parsed.ok) {
    return jsonWithCors(
      { error: 'invalid_client_metadata', error_description: parsed.message },
      400,
    )
  }

  const clientName =
    typeof parsed.body.client_name === 'string' && parsed.body.client_name.trim()
      ? parsed.body.client_name.trim().slice(0, 120)
      : 'MCP Client'

  const redirectUris = Array.isArray(parsed.body.redirect_uris)
    ? parsed.body.redirect_uris.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : []

  if (redirectUris.length === 0) {
    return jsonWithCors(
      { error: 'invalid_redirect_uri', error_description: 'redirect_uris array is required.' },
      400,
    )
  }

  const authMethod =
    parsed.body.token_endpoint_auth_method === 'client_secret_post'
      ? 'client_secret_post'
      : 'none'

  let rawSecret: string | undefined
  let secretHash: string | undefined
  if (authMethod === 'client_secret_post') {
    rawSecret = `bp_sec_${crypto.randomBytes(24).toString('base64url')}`
    secretHash = crypto.createHash('sha256').update(rawSecret, 'utf8').digest('hex')
  }

  const supabase = createApiAnonClient()
  if (!supabase) {
    return jsonWithCors(
      { error: 'server_error', error_description: 'Supabase is not configured.' },
      500,
    )
  }

  const { data, error } = await supabase.rpc('oauth_register_client', {
    p_client_name: clientName,
    p_redirect_uris: redirectUris,
    p_auth_method: authMethod,
    p_secret_hash: secretHash,
  })

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return jsonWithCors(
      { error: 'server_error', error_description: 'Unable to register OAuth client.' },
      500,
    )
  }

  const res = data as Record<string, unknown>
  if (!res.ok) {
    return jsonWithCors(
      {
        error: typeof res.error === 'string' ? res.error : 'invalid_client_metadata',
        error_description:
          typeof res.error_description === 'string' ? res.error_description : 'Registration rejected.',
      },
      400,
    )
  }

  return jsonWithCors(
    {
      client_id: res.client_id,
      ...(rawSecret ? { client_secret: rawSecret } : {}),
      client_name: res.client_name,
      redirect_uris: res.redirect_uris,
      grant_types: res.grant_types,
      response_types: ['code'],
      token_endpoint_auth_method: res.token_endpoint_auth_method,
    },
    201,
  )
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: oauthCorsHeaders() })
}
