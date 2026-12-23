import { createClient } from 'npm:@supabase/supabase-js@2'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
const API_TOKEN_RE = /^bp_live_[A-Za-z0-9_-]{32,128}$/

function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif'
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp'
  return null
}

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse(405, { ok: false, status: 405, error_code: 'METHOD_NOT_ALLOWED', error_message: 'Use POST.' })
  }

  const authHeader = req.headers.get('authorization') || ''
  const match = authHeader.match(/^Bearer\s+(\S+)$/i)
  const token = match?.[1]?.trim() || ''
  if (!token) {
    return jsonResponse(401, { ok: false, status: 401, error_code: 'UNAUTHORIZED', error_message: 'Missing Bearer token.' })
  }

  const authKind = req.headers.get('x-bp-auth-kind') === 'oauth_token' ? 'oauth_token' : 'api_token'
  if (authKind === 'api_token' && !API_TOKEN_RE.test(token)) {
    return jsonResponse(401, { ok: false, status: 401, error_code: 'UNAUTHORIZED', error_message: 'Malformed API token.' })
  }

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return jsonResponse(400, { ok: false, status: 400, error_code: 'BAD_REQUEST', error_message: 'Invalid multipart form data.' })
  }

  const file = formData.get('file')
  if (!(file instanceof File) || file.size <= 0) {
    return jsonResponse(422, { ok: false, status: 422, error_code: 'VALIDATION_ERROR', error_message: 'Non-empty image "file" is required.' })
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return jsonResponse(413, { ok: false, status: 413, error_code: 'PAYLOAD_TOO_LARGE', error_message: 'Image exceeds 10 MB limit.' })
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const detectedMime = detectImageMime(bytes)
  if (!detectedMime || !ALLOWED_MIMES.has(detectedMime)) {
    return jsonResponse(422, { ok: false, status: 422, error_code: 'VALIDATION_ERROR', error_message: 'Only PNG, JPEG, WebP, and GIF images are allowed.' })
  }
  if (file.type && ALLOWED_MIMES.has(file.type) && file.type !== detectedMime) {
    return jsonResponse(422, { ok: false, status: 422, error_code: 'VALIDATION_ERROR', error_message: 'Declared MIME type mismatches image contents.' })
  }

  const rawKind = String(formData.get('kind') || 'inline').trim()
  const kind = ['cover', 'inline', 'logo', 'publication_cover'].includes(rawKind) ? rawKind : 'inline'
  const rawPubId = String(formData.get('publication_id') || '').trim()
  const publicationId = (kind === 'logo' || kind === 'publication_cover') && rawPubId ? rawPubId : null

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return jsonResponse(500, { ok: false, status: 500, error_code: 'CONFIGURATION_ERROR', error_message: 'Supabase Edge environment missing.' })
  }

  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const requestId = req.headers.get('x-bp-request-id') || crypto.randomUUID()
  const payload = { request_id: requestId, kind, ...(publicationId ? { publication_id: publicationId } : {}) }

  const rpcRes =
    authKind === 'oauth_token'
      ? await anonClient.rpc('mcp_oauth_execute', {
          p_access_token: token,
          p_action: 'media.prepare',
          p_payload: payload,
        })
      : await anonClient.rpc('api_v1_execute', {
          p_token: token,
          p_action: 'media.prepare',
          p_payload: payload,
        })

  const prep = rpcRes.data as Record<string, unknown> | null
  if (rpcRes.error || !prep || !prep.ok || !prep.data || typeof prep.data !== 'object') {
    const status = typeof prep?.status === 'number' ? prep.status : 403
    return jsonResponse(status, {
      ok: false,
      status,
      error_code: (prep?.error_code as string) || 'FORBIDDEN',
      error_message: (prep?.error_message as string) || 'Unauthorized media upload.',
      rate_limit: prep?.rate_limit,
    })
  }

  const prepData = prep.data as { user_id: string; bucket: 'article-images' | 'publication-assets'; publication_id?: string }
  const folder = (prepData.bucket === 'publication-assets' && prepData.publication_id ? prepData.publication_id : prepData.user_id).replace(/[^a-zA-Z0-9-]/g, '')
  const ext = EXT_BY_MIME[detectedMime] || 'png'
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  const storagePath = `${folder}/${kind}-${Date.now()}-${rand}.${ext}`

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { error: uploadErr } = await adminClient.storage
    .from(prepData.bucket)
    .upload(storagePath, bytes, { contentType: detectedMime, cacheControl: '3600', upsert: false })

  if (uploadErr) {
    return jsonResponse(500, { ok: false, status: 500, error_code: 'UPLOAD_FAILED', error_message: 'Unable to store image.' })
  }

  const { data: urlData } = adminClient.storage.from(prepData.bucket).getPublicUrl(storagePath)

  return jsonResponse(201, {
    ok: true,
    status: 201,
    url: urlData.publicUrl,
    bucket: prepData.bucket,
    path: storagePath,
    kind,
    mime_type: detectedMime,
    size_bytes: file.size,
    rate_limit: prep.rate_limit,
  })
})
