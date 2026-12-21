import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { createApiAnonClient, type GatewayResult } from '@/lib/api/supabaseGateway'
import { getPublicOrigin } from '@/lib/mcp/security'
import type { Json } from '@/types/database.types'

const OAUTH_TOKEN_RE = /^bp_mcp_[A-Za-z0-9_-]{32,128}$/
const API_TOKEN_RE = /^bp_live_[A-Za-z0-9_-]{32,128}$/

export interface McpAuthCredentials {
  kind: 'oauth' | 'api_token'
  token: string
  expectedResource: string
}

export type McpAuthResult =
  | { ok: true; credentials: McpAuthCredentials; requestId: string }
  | { ok: false; status: number; code: string; message: string; wwwAuthenticate: string; requestId: string }

export function buildWwwAuthenticate(origin: string, scope = 'articles:read profile:read'): string {
  return `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="${scope}"`
}

export function parseMcpBearerCredentials(request: NextRequest | Request, serverOrigin?: string): McpAuthResult {
  const requestId = crypto.randomUUID()
  const origin = serverOrigin ?? getPublicOrigin(request)
  const expectedResource = `${origin}/mcp`
  const wwwAuthenticate = buildWwwAuthenticate(origin)

  const auth = request.headers.get('authorization')?.trim()
  if (!auth) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Authentication required. Present a valid OAuth 2.1 access token or personal API token.',
      wwwAuthenticate,
      requestId,
    }
  }

  const match = /^Bearer\s+(\S+)$/i.exec(auth)
  if (!match) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Authorization header must use Bearer authentication.',
      wwwAuthenticate,
      requestId,
    }
  }

  const token = match[1].trim()
  if (OAUTH_TOKEN_RE.test(token)) {
    return {
      ok: true,
      requestId,
      credentials: { kind: 'oauth', token, expectedResource },
    }
  }
  if (API_TOKEN_RE.test(token)) {
    return {
      ok: true,
      requestId,
      credentials: { kind: 'api_token', token, expectedResource },
    }
  }

  return {
    ok: false,
    status: 401,
    code: 'UNAUTHORIZED',
    message: 'Unrecognized Bearer token format.',
    wwwAuthenticate,
    requestId,
  }
}

export async function executeMcpBackendAction(
  creds: McpAuthCredentials,
  action: string,
  payload: Record<string, unknown> = {},
  requestId?: string,
): Promise<GatewayResult> {
  const client = createApiAnonClient()
  if (!client) {
    return {
      ok: false,
      status: 500,
      error_code: 'CONFIGURATION_ERROR',
      error_message: 'Supabase backend is not configured.',
    }
  }

  const enrichedPayload = {
    request_id: requestId ?? crypto.randomUUID(),
    method: 'POST',
    path: '/mcp',
    expected_resource: creds.expectedResource,
    ...payload,
  } as Json

  const rpcRes =
    creds.kind === 'oauth'
      ? await client.rpc('mcp_oauth_execute', {
          p_access_token: creds.token,
          p_action: action,
          p_payload: enrichedPayload,
        })
      : await client.rpc('api_v1_execute', {
          p_token: creds.token,
          p_action: action,
          p_payload: enrichedPayload,
        })

  if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object' || Array.isArray(rpcRes.data)) {
    return {
      ok: false,
      status: 500,
      error_code: 'INTERNAL_ERROR',
      error_message: 'An internal error occurred while executing the MCP action.',
    }
  }

  return rpcRes.data as unknown as GatewayResult
}
