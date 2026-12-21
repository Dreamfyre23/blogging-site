import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { TOKEN_PREFIX } from '@/lib/api/constants'

const TOKEN_FORMAT_RE = /^bp_live_[A-Za-z0-9_-]{32,128}$/

export interface GeneratedApiToken {
  rawToken: string
  tokenPrefix: string
  tokenHash: string
}

export function generateApiToken(): GeneratedApiToken {
  const secret = crypto.randomBytes(32).toString('base64url')
  const rawToken = `${TOKEN_PREFIX}${secret}`
  const tokenPrefix = rawToken.slice(0, 16)
  const tokenHash = hashApiToken(rawToken)
  return { rawToken, tokenPrefix, tokenHash }
}

export function hashApiToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex')
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) {
    return false
  }
  const bufA = Buffer.from(a, 'hex')
  const bufB = Buffer.from(b, 'hex')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function extractBearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization')?.trim()
  if (!auth) return null
  const match = /^Bearer\s+(\S+)$/i.exec(auth)
  if (!match) return null
  const candidate = match[1].trim()
  return TOKEN_FORMAT_RE.test(candidate) ? candidate : ''
}

/**
 * Extracts optional non-secret client identifier header for logging/observability.
 * This NEVER authorizes requests.
 */
export function extractPublicClientId(request: NextRequest): string | null {
  const raw =
    request.headers.get('x-app-key')?.trim() ||
    request.headers.get('x-client-id')?.trim() ||
    ''
  if (!raw) return null
  return raw.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64) || null
}

export function extractIdempotencyKey(request: NextRequest): string | null {
  const raw = request.headers.get('idempotency-key')?.trim()
  return raw || null
}

export function buildRequestContext(request: NextRequest, pathOverride?: string) {
  return {
    request_id: crypto.randomUUID(),
    method: request.method.toUpperCase(),
    path: pathOverride ?? request.nextUrl.pathname,
    client_id: extractPublicClientId(request),
    idempotency_key: extractIdempotencyKey(request),
  }
}
