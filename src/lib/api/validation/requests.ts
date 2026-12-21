import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { API_MAX_JSON_BYTES, ALLOWED_UPLOAD_MIME_TYPES } from '@/lib/api/constants'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_RE.test(value.trim()))
}

export async function parseJsonBody(
  request: NextRequest,
  maxBytes: number = API_MAX_JSON_BYTES,
): Promise<{ ok: true; body: Record<string, unknown>; raw: string } | { ok: false; status: number; code: string; message: string }> {
  const contentLength = request.headers.get('content-length')
  if (contentLength) {
    const parsedLen = Number.parseInt(contentLength, 10)
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: `JSON payload exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      }
    }
  }

  let raw = ''
  try {
    raw = await request.text()
  } catch {
    return { ok: false, status: 400, code: 'BAD_REQUEST', message: 'Unable to read request body.' }
  }

  if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: `JSON payload exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
    }
  }

  if (!raw.trim()) {
    return { ok: true, body: {}, raw: '' }
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, status: 400, code: 'BAD_REQUEST', message: 'Request body must be a JSON object.' }
    }
    return { ok: true, body: parsed as Record<string, unknown>, raw }
  } catch {
    return { ok: false, status: 400, code: 'BAD_REQUEST', message: 'Malformed JSON body.' }
  }
}

export function hashRequestPayload(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex')
}

export function isAllowedImageMime(mime: string): mime is (typeof ALLOWED_UPLOAD_MIME_TYPES)[number] {
  return (ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(mime)
}

/**
 * Verifies magic bytes of uploaded images to defend against spoofed Content-Type headers.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png'
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }

  // GIF: 47 49 46 38 (GIF8)
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif'
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }

  return null
}

/**
 * Builds a strictly sanitized, traversal-free storage path.
 */
export function buildSafeStoragePath(scopeFolder: string, kind: string, ext: string): string {
  const safeFolder = scopeFolder.replace(/[^a-zA-Z0-9-]/g, '')
  const safeKind = kind.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'image'
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png'
  const nonce = crypto.randomBytes(6).toString('hex')
  return `${safeFolder}/${safeKind}-${Date.now()}-${nonce}.${safeExt}`
}
