import type { NextRequest } from 'next/server'
import { ALL_API_SCOPES } from '@/lib/api/constants'
import { getPublicOrigin, jsonWithCors, oauthCorsHeaders } from '@/lib/mcp/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const origin = getPublicOrigin(request)
  return jsonWithCors({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    revocation_endpoint: `${origin}/api/oauth/revoke`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
    revocation_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
    scopes_supported: ALL_API_SCOPES,
    service_documentation: `${origin}/developers/mcp`,
  })
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: oauthCorsHeaders() })
}
