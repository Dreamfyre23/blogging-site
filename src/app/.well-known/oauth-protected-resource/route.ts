import type { NextRequest } from 'next/server'
import { ALL_API_SCOPES } from '@/lib/api/constants'
import { getPublicOrigin, jsonWithCors, oauthCorsHeaders } from '@/lib/mcp/security'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const origin = getPublicOrigin(request)
  return jsonWithCors({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ALL_API_SCOPES,
    bearer_methods_supported: ['header'],
    resource_documentation: `${origin}/developers/mcp`,
  })
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: oauthCorsHeaders() })
}
