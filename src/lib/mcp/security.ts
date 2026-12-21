import { NextResponse, type NextRequest } from 'next/server'

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:6274', // Official MCP Inspector UI
  'http://127.0.0.1:6274',
]

const TRUSTED_WEB_CLIENT_ORIGINS = [
  'https://chatgpt.com',
  'https://chat.openai.com',
  'https://claude.ai',
]

export function getPublicOrigin(request?: NextRequest | Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (configured && !configured.includes('localhost:3000')) {
    return configured.replace(/\/+$/, '')
  }

  if (request) {
    const proto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
      (request.url.startsWith('https://') ? 'https' : 'http')
    const host =
      request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
      request.headers.get('host')?.trim()
    if (host) {
      return `${proto}://${host}`
    }
    try {
      return new URL(request.url).origin
    } catch {
      // ignore
    }
  }

  return (configured || 'http://localhost:3000').replace(/\/+$/, '')
}

export function isHostAllowed(request: NextRequest | Request): boolean {
  const rawAllowedHosts = process.env.MCP_ALLOWED_HOSTS?.trim()
  const hostHeader =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.trim() ||
    ''

  if (!hostHeader || /[\s\\/@]/.test(hostHeader)) return false

  if (!rawAllowedHosts) return true
  const allowed = rawAllowedHosts
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
  if (allowed.length === 0) return true
  return allowed.includes(hostHeader.toLowerCase())
}

export function isOriginAllowed(originHeader: string | null, serverOrigin: string): boolean {
  if (!originHeader) return true // Non-browser CLI / desktop MCP clients do not send Origin
  const normalized = originHeader.trim().replace(/\/+$/, '')
  if (normalized === serverOrigin.replace(/\/+$/, '')) return true
  if (TRUSTED_WEB_CLIENT_ORIGINS.includes(normalized)) return true

  if (process.env.NODE_ENV !== 'production' && DEFAULT_DEV_ORIGINS.includes(normalized)) {
    return true
  }
  // Also allow local MCP Inspector on localhost/127.0.0.1 in non-prod or loopback server
  if (
    /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(normalized) &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(serverOrigin)
  ) {
    return true
  }

  const extra = process.env.MCP_ALLOWED_ORIGINS?.trim()
  if (extra) {
    const list = extra
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
    if (list.includes(normalized)) return true
  }

  return false
}

export function buildMcpCorsHeaders(originHeader: string | null, serverOrigin: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Accept, Last-Event-ID',
    'Access-Control-Expose-Headers':
      'Mcp-Session-Id, WWW-Authenticate, X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  }

  if (originHeader && isOriginAllowed(originHeader, serverOrigin)) {
    headers['Access-Control-Allow-Origin'] = originHeader.trim()
  }

  return headers
}

export function oauthCorsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
  }
}

export function jsonWithCors(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
) {
  return NextResponse.json(body, {
    status,
    headers: {
      ...oauthCorsHeaders(),
      ...(extraHeaders ?? {}),
    },
  })
}
