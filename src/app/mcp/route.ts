import { NextResponse, type NextRequest } from 'next/server'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { API_MAX_JSON_BYTES } from '@/lib/api/constants'
import { parseMcpBearerCredentials, executeMcpBackendAction } from '@/lib/mcp/auth'
import {
  buildMcpCorsHeaders,
  getPublicOrigin,
  isHostAllowed,
  isOriginAllowed,
} from '@/lib/mcp/security'
import { createBloggingMcpServer } from '@/lib/mcp/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function withCors(response: Response, corsHeaders: Record<string, string>): Response {
  const headers = new Headers(response.headers)
  for (const [key, val] of Object.entries(corsHeaders)) {
    if (key.toLowerCase() === 'cache-control' && headers.has('Cache-Control')) continue
    headers.set(key, val)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

async function handleMcp(request: NextRequest): Promise<Response> {
  const origin = getPublicOrigin(request)
  const originHeader = request.headers.get('origin')
  const corsHeaders = buildMcpCorsHeaders(originHeader, origin)

  if (!isHostAllowed(request)) {
    return NextResponse.json(
      { error: 'forbidden_host', message: 'Invalid Host header.' },
      { status: 403, headers: corsHeaders },
    )
  }

  if (!isOriginAllowed(originHeader, origin)) {
    return NextResponse.json(
      { error: 'forbidden_origin', message: 'Origin is not permitted.' },
      { status: 403, headers: corsHeaders },
    )
  }

  const contentLength = request.headers.get('content-length')
  if (contentLength) {
    const parsedLen = Number.parseInt(contentLength, 10)
    if (Number.isFinite(parsedLen) && parsedLen > API_MAX_JSON_BYTES) {
      return NextResponse.json(
        { error: 'payload_too_large', message: 'Request body exceeds 2 MB limit.' },
        { status: 413, headers: corsHeaders },
      )
    }
  }

  const auth = parseMcpBearerCredentials(request, origin)
  if (!auth.ok) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        error: { code: -32001, message: auth.message },
        id: null,
      },
      {
        status: auth.status,
        headers: {
          ...corsHeaders,
          'WWW-Authenticate': auth.wwwAuthenticate,
          'X-Request-Id': auth.requestId,
        },
      },
    )
  }

  // Validate token + enforce distributed rate limit before opening MCP transport
  const checkAction = auth.credentials.kind === 'oauth' ? 'oauth.introspect' : 'api.introspect'
  const preflight = await executeMcpBackendAction(auth.credentials, checkAction, {}, auth.requestId)
  if (!preflight.ok) {
    const headers: Record<string, string> = {
      ...corsHeaders,
      'X-Request-Id': auth.requestId,
    }
    if (preflight.status === 401) {
      headers['WWW-Authenticate'] = `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", error="invalid_token"`
    }
    if (preflight.rate_limit) {
      headers['X-RateLimit-Limit'] = String(preflight.rate_limit.limit)
      headers['X-RateLimit-Remaining'] = String(preflight.rate_limit.remaining)
      headers['X-RateLimit-Reset'] = String(preflight.rate_limit.reset)
      if (!preflight.rate_limit.allowed) {
        headers['Retry-After'] = String(
          Math.max(1, preflight.rate_limit.reset - Math.floor(Date.now() / 1000)),
        )
      }
    }
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        error: {
          code: preflight.status === 429 ? -32029 : -32001,
          message: preflight.error_message || 'Authentication or rate limit check failed.',
        },
        id: null,
      },
      { status: preflight.status || 401, headers },
    )
  }

  let parsedBody: unknown
  if (request.method === 'POST') {
    const raw = await request.text()
    if (Buffer.byteLength(raw, 'utf8') > API_MAX_JSON_BYTES) {
      return NextResponse.json(
        { jsonrpc: '2.0', error: { code: -32000, message: 'Payload exceeds 2 MB limit.' }, id: null },
        { status: 413, headers: corsHeaders },
      )
    }
    if (raw.trim()) {
      try {
        parsedBody = JSON.parse(raw)
      } catch {
        return NextResponse.json(
          { jsonrpc: '2.0', error: { code: -32700, message: 'Parse error: malformed JSON.' }, id: null },
          { status: 400, headers: corsHeaders },
        )
      }
    }
  }

  const server = createBloggingMcpServer(auth.credentials, auth.requestId, origin)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })

  try {
    await server.connect(transport)
    const response = await transport.handleRequest(request, { parsedBody })
    const headers: Record<string, string> = {
      ...corsHeaders,
      'X-Request-Id': auth.requestId,
    }
    if (preflight.rate_limit) {
      headers['X-RateLimit-Limit'] = String(preflight.rate_limit.limit)
      headers['X-RateLimit-Remaining'] = String(preflight.rate_limit.remaining)
      headers['X-RateLimit-Reset'] = String(preflight.rate_limit.reset)
    }
    return withCors(response, headers)
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal MCP server error.' },
        id: null,
      },
      { status: 500, headers: { ...corsHeaders, 'X-Request-Id': auth.requestId } },
    )
  }
}

export async function POST(request: NextRequest) {
  return handleMcp(request)
}

export async function GET(request: NextRequest) {
  return handleMcp(request)
}

export async function DELETE(request: NextRequest) {
  return handleMcp(request)
}

export async function OPTIONS(request: NextRequest) {
  const origin = getPublicOrigin(request)
  const originHeader = request.headers.get('origin')
  if (!isOriginAllowed(originHeader, origin)) {
    return new Response(null, { status: 403 })
  }
  return new Response(null, {
    status: 204,
    headers: buildMcpCorsHeaders(originHeader, origin),
  })
}
