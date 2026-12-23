import type { NextRequest } from 'next/server'
import { API_MAX_IMAGE_BYTES, API_MAX_JSON_BYTES, EXTENSION_BY_MIME } from '@/lib/api/constants'
import { callApiGateway, createServerStorageAdminClient, type GatewayRateLimit, type GatewayResult } from '@/lib/api/supabaseGateway'
import {
  buildSafeStoragePath,
  detectImageMimeFromBytes,
  hashRequestPayload,
  isAllowedImageMime,
  parseJsonBody,
} from '@/lib/api/validation/requests'

function getSupabasePublicEnv(): { url: string; anonKey: string } {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.VITE_SUPABASE_URL?.trim() ||
    ''
  ).replace(/\/+$/, '')
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    ''
  return { url, anonKey }
}

const MAX_MULTIPART_ARTICLE_BYTES = 25 * 1024 * 1024 // 25 MB combined multipart form limit
const COVER_FIELD_NAMES = new Set(['cover_image', 'cover', 'coverImage'])
const GENERIC_IMAGE_FIELD_NAMES = new Set(['images', 'images[]', 'inline_images', 'inline_images[]', 'image', 'file'])

export interface ValidatedImageFile {
  ok: true
  bytes: Uint8Array
  mime: string
  size: number
}

export interface ImageValidationFailure {
  ok: false
  status: number
  code: string
  message: string
}

export async function validateImageUploadFile(
  file: File,
  fieldLabel = 'file',
): Promise<ValidatedImageFile | ImageValidationFailure> {
  if (file.size <= 0) {
    return {
      ok: false,
      status: 422,
      code: 'VALIDATION_ERROR',
      message: `Uploaded image (${fieldLabel}) is empty.`,
    }
  }

  if (file.size > API_MAX_IMAGE_BYTES) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: `Image file (${fieldLabel}) exceeds the 10 MB upload limit.`,
    }
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const detectedMime = detectImageMimeFromBytes(bytes)
  if (!detectedMime || !isAllowedImageMime(detectedMime)) {
    return {
      ok: false,
      status: 422,
      code: 'VALIDATION_ERROR',
      message: `Unsupported image format (${fieldLabel}). Only PNG, JPEG, WebP, and GIF images are allowed.`,
    }
  }

  if (file.type && isAllowedImageMime(file.type) && file.type !== detectedMime) {
    return {
      ok: false,
      status: 422,
      code: 'VALIDATION_ERROR',
      message: `Declared Content-Type for "${fieldLabel}" does not match actual image file contents.`,
    }
  }

  return {
    ok: true,
    bytes,
    mime: detectedMime,
    size: file.size,
  }
}

export async function uploadValidatedImageToStorage(params: {
  token: string
  authKind?: 'api_token' | 'oauth_token'
  ctx: { request_id: string; client_id: string | null }
  file: ValidatedImageFile
  kind: 'cover' | 'inline' | 'logo' | 'publication_cover'
  publicationId?: string | null
  logPath: string
  prepareUpload?: (payload: Record<string, unknown>) => Promise<GatewayResult>
}): Promise<
  | {
      ok: true
      url: string
      bucket: 'article-images' | 'publication-assets'
      path: string
      kind: string
      mime_type: string
      size_bytes: number
      rate_limit?: GatewayRateLimit
    }
  | {
      ok: false
      status: number
      code: string
      message: string
      rate_limit?: GatewayRateLimit
    }
> {
  const startMs = Date.now()
  const authKind = params.authKind ?? 'api_token'
  const targetPubId =
    params.kind === 'logo' || params.kind === 'publication_cover'
      ? params.publicationId ?? null
      : null

  const adminClient = createServerStorageAdminClient()
  if (!adminClient) {
    const { url: supabaseUrl, anonKey } = getSupabasePublicEnv()
    if (!supabaseUrl || !anonKey) {
      return {
        ok: false,
        status: 500,
        code: 'CONFIGURATION_ERROR',
        message: 'Supabase URL or anon key is not configured.',
      }
    }

    const edgeForm = new FormData()
    const ext = EXTENSION_BY_MIME[params.file.mime] || 'png'
    const arrayBuffer = params.file.bytes.buffer.slice(
      params.file.bytes.byteOffset,
      params.file.bytes.byteOffset + params.file.bytes.byteLength,
    ) as ArrayBuffer
    edgeForm.set('file', new Blob([arrayBuffer], { type: params.file.mime }), `${params.kind}.${ext}`)
    edgeForm.set('kind', params.kind)
    if (targetPubId) edgeForm.set('publication_id', targetPubId)

    let edgeRes: Response
    try {
      edgeRes = await fetch(`${supabaseUrl}/functions/v1/api-media-upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.token}`,
          apikey: anonKey,
          'x-bp-auth-kind': authKind,
          'x-bp-request-id': params.ctx.request_id,
        },
        body: edgeForm,
      })
    } catch {
      return {
        ok: false,
        status: 502,
        code: 'UPLOAD_FAILED',
        message: 'Unable to reach media upload service.',
      }
    }

    const edgeJson = (await edgeRes.json().catch(() => null)) as Record<string, unknown> | null
    if (!edgeRes.ok || !edgeJson?.ok || typeof edgeJson.url !== 'string') {
      return {
        ok: false,
        status: edgeRes.status || 500,
        code: (typeof edgeJson?.error_code === 'string' && edgeJson.error_code) || 'UPLOAD_FAILED',
        message:
          (typeof edgeJson?.error_message === 'string' && edgeJson.error_message) ||
          'Unable to upload image via media service.',
        rate_limit: edgeJson?.rate_limit as GatewayRateLimit | undefined,
      }
    }

    return {
      ok: true,
      url: edgeJson.url,
      bucket: (edgeJson.bucket as 'article-images' | 'publication-assets') || 'article-images',
      path: String(edgeJson.path || ''),
      kind: String(edgeJson.kind || params.kind),
      mime_type: String(edgeJson.mime_type || params.file.mime),
      size_bytes: Number(edgeJson.size_bytes || params.file.size),
      rate_limit: edgeJson.rate_limit as GatewayRateLimit | undefined,
    }
  }

  const preparePayload = {
    ...params.ctx,
    publication_id: targetPubId,
    kind: params.kind,
  }
  const prep = params.prepareUpload
    ? await params.prepareUpload(preparePayload)
    : await callApiGateway(params.token, 'media.prepare', preparePayload)

  if (!prep.ok || !prep.data || typeof prep.data !== 'object') {
    return {
      ok: false,
      status: prep.status,
      code: prep.error_code || 'FORBIDDEN',
      message: prep.error_message || 'Unable to authorize media upload.',
      rate_limit: prep.rate_limit,
    }
  }

  const prepData = prep.data as {
    user_id: string
    bucket: 'article-images' | 'publication-assets'
    publication_id?: string
  }

  const ext = EXTENSION_BY_MIME[params.file.mime] || 'png'
  const folder =
    prepData.bucket === 'publication-assets' && prepData.publication_id
      ? prepData.publication_id
      : prepData.user_id
  const storagePath = buildSafeStoragePath(folder, params.kind, ext)

  const { error: uploadError } = await adminClient.storage
    .from(prepData.bucket)
    .upload(storagePath, params.file.bytes, {
      contentType: params.file.mime,
      cacheControl: '3600',
      upsert: false,
    })

  if (uploadError) {
    await callApiGateway(params.token, 'log.record', {
      request_id: params.ctx.request_id,
      client_id: params.ctx.client_id,
      log_method: 'POST',
      log_path: params.logPath,
      log_action: 'media.upload',
      log_status: 500,
      log_error_code: 'UPLOAD_FAILED',
      duration_ms: Date.now() - startMs,
    })

    return {
      ok: false,
      status: 500,
      code: 'UPLOAD_FAILED',
      message: 'Unable to upload image to storage.',
      rate_limit: prep.rate_limit,
    }
  }

  const { data: pubData } = adminClient.storage.from(prepData.bucket).getPublicUrl(storagePath)

  await callApiGateway(params.token, 'log.record', {
    request_id: params.ctx.request_id,
    client_id: params.ctx.client_id,
    log_method: 'POST',
    log_path: params.logPath,
    log_action: 'media.upload',
    log_status: 201,
    duration_ms: Date.now() - startMs,
  })

  return {
    ok: true,
    url: pubData.publicUrl,
    bucket: prepData.bucket,
    path: storagePath,
    kind: params.kind,
    mime_type: params.file.mime,
    size_bytes: params.file.size,
    rate_limit: prep.rate_limit,
  }
}

function replaceTiptapInlineImageSrcs(
  node: unknown,
  urlMap: Map<string, string>,
): { value: unknown; missingRef?: string } {
  if (!node || typeof node !== 'object') return { value: node }
  if (Array.isArray(node)) {
    const nextArr: unknown[] = []
    for (const item of node) {
      const res = replaceTiptapInlineImageSrcs(item, urlMap)
      if (res.missingRef) return res
      nextArr.push(res.value)
    }
    return { value: nextArr }
  }

  const obj = { ...(node as Record<string, unknown>) }
  if (obj.type === 'image' && obj.attrs && typeof obj.attrs === 'object' && !Array.isArray(obj.attrs)) {
    const attrs = { ...(obj.attrs as Record<string, unknown>) }
    if (typeof attrs.src === 'string') {
      const rawSrc = attrs.src.trim()
      const mapped = urlMap.get(rawSrc)
      if (mapped) {
        attrs.src = mapped
      } else if (rawSrc.startsWith('attachment://') || rawSrc.startsWith('cid:')) {
        return { value: node, missingRef: rawSrc }
      }
    }
    obj.attrs = attrs
  }

  if ('content' in obj) {
    const res = replaceTiptapInlineImageSrcs(obj.content, urlMap)
    if (res.missingRef) return res
    obj.content = res.value
  }

  return { value: obj }
}

function collectPlaceholderRefs(node: unknown, refs: Set<string>): void {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectPlaceholderRefs(item, refs)
    return
  }
  const obj = node as Record<string, unknown>
  if (obj.type === 'image' && obj.attrs && typeof obj.attrs === 'object' && !Array.isArray(obj.attrs)) {
    const src = (obj.attrs as Record<string, unknown>).src
    if (typeof src === 'string') {
      const trimmed = src.trim()
      if (trimmed.startsWith('attachment://') || trimmed.startsWith('cid:')) {
        refs.add(trimmed)
      }
    }
  }
  if ('content' in obj) collectPlaceholderRefs(obj.content, refs)
}

export async function parseArticleRequestWithMedia(params: {
  request: NextRequest
  token: string
  ctx: { request_id: string; client_id: string | null }
  mode: 'create' | 'update'
  logPath: string
}): Promise<
  | { ok: true; body: Record<string, unknown>; requestHash: string }
  | { ok: false; status: number; code: string; message: string; rateLimit?: GatewayRateLimit }
> {
  const { request, token, ctx, mode, logPath } = params
  const contentType = (request.headers.get('content-type') || '').toLowerCase()

  if (!contentType.includes('multipart/form-data')) {
    const parsed = await parseJsonBody(request)
    if (!parsed.ok) return parsed
    const { author_id: _ignoredAuthorId, ...safeBody } = parsed.body
    void _ignoredAuthorId
    return {
      ok: true,
      body: safeBody,
      requestHash: hashRequestPayload(parsed.raw),
    }
  }

  const contentLength = request.headers.get('content-length')
  if (contentLength) {
    const len = Number.parseInt(contentLength, 10)
    if (Number.isFinite(len) && len > MAX_MULTIPART_ARTICLE_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Multipart article payload exceeds the 25 MB maximum size.',
      }
    }
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return {
      ok: false,
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Unable to parse multipart/form-data request body.',
    }
  }

  let body: Record<string, unknown> = {}

  const jsonPayloadRaw = formData.get('payload') ?? formData.get('article') ?? formData.get('data')
  if (typeof jsonPayloadRaw === 'string' && jsonPayloadRaw.trim()) {
    if (Buffer.byteLength(jsonPayloadRaw, 'utf8') > API_MAX_JSON_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Article metadata JSON exceeds 2 MB.',
      }
    }
    try {
      const parsedJson: unknown = JSON.parse(jsonPayloadRaw)
      if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
        return {
          ok: false,
          status: 400,
          code: 'BAD_REQUEST',
          message: 'Multipart "payload" field must be a JSON object.',
        }
      }
      body = { ...(parsedJson as Record<string, unknown>) }
    } catch {
      return {
        ok: false,
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Malformed JSON in multipart "payload" field.',
      }
    }
  }

  const scalarStringFields = [
    'title',
    'slug',
    'excerpt',
    'cover_image_url',
    'publication_id',
    'category_id',
    'visibility',
    'status',
    'seo_title',
    'seo_description',
    'canonical_url',
  ] as const

  for (const key of scalarStringFields) {
    const val = formData.get(key)
    if (typeof val === 'string') {
      body[key] = val === '' && (key === 'publication_id' || key === 'category_id') ? null : val
    }
  }

  const rawContent = formData.get('content')
  if (typeof rawContent === 'string' && rawContent.trim()) {
    try {
      const parsedContent: unknown = JSON.parse(rawContent)
      if (!parsedContent || typeof parsedContent !== 'object' || Array.isArray(parsedContent)) {
        return {
          ok: false,
          status: 422,
          code: 'VALIDATION_ERROR',
          message: 'Field "content" must be a valid Tiptap JSON object.',
        }
      }
      body.content = parsedContent
    } catch {
      return {
        ok: false,
        status: 422,
        code: 'VALIDATION_ERROR',
        message: 'Field "content" must be valid JSON.',
      }
    }
  }

  const rawTags = formData.get('tags')
  if (typeof rawTags === 'string' && rawTags.trim()) {
    const trimmed = rawTags.trim()
    if (trimmed.startsWith('[')) {
      try {
        const parsedTags: unknown = JSON.parse(trimmed)
        if (!Array.isArray(parsedTags)) {
          return { ok: false, status: 422, code: 'VALIDATION_ERROR', message: 'Field "tags" must be an array.' }
        }
        body.tags = parsedTags
      } catch {
        return { ok: false, status: 422, code: 'VALIDATION_ERROR', message: 'Malformed JSON in "tags" field.' }
      }
    } else {
      body.tags = trimmed
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    }
  }

  delete body.author_id

  if (mode === 'create') {
    const titleStr = typeof body.title === 'string' ? body.title.trim() : ''
    if (!titleStr || titleStr.length > 200) {
      return {
        ok: false,
        status: 422,
        code: 'VALIDATION_ERROR',
        message: 'Title must be between 1 and 200 characters.',
      }
    }
  }

  let coverFile: File | null = null
  const inlineFiles: { fieldName: string; file: File }[] = []

  for (const [fieldName, entry] of formData.entries()) {
    if (!(entry instanceof File)) continue
    if (COVER_FIELD_NAMES.has(fieldName)) {
      coverFile = entry
    } else {
      inlineFiles.push({ fieldName, file: entry })
    }
  }

  // Validate all attached files before performing any uploads
  let validatedCover: ValidatedImageFile | null = null
  if (coverFile) {
    const check = await validateImageUploadFile(coverFile, 'cover_image')
    if (!check.ok) return check
    validatedCover = check
  }

  const validatedInlines: { fieldName: string; file: File; validated: ValidatedImageFile }[] = []
  for (const item of inlineFiles) {
    const check = await validateImageUploadFile(item.file, item.file.name || item.fieldName)
    if (!check.ok) return check
    validatedInlines.push({ ...item, validated: check })
  }

  // Ensure any attachment:// or cid: placeholders in content actually match an attached file
  const availableKeys = new Set<string>()
  for (const item of validatedInlines) {
    if (item.file.name) {
      availableKeys.add(item.file.name)
      availableKeys.add(`attachment://${item.file.name}`)
      availableKeys.add(`cid:${item.file.name}`)
    }
    if (!GENERIC_IMAGE_FIELD_NAMES.has(item.fieldName)) {
      availableKeys.add(item.fieldName)
      availableKeys.add(`attachment://${item.fieldName}`)
      availableKeys.add(`cid:${item.fieldName}`)
    }
  }

  const contentRefs = new Set<string>()
  collectPlaceholderRefs(body.content, contentRefs)
  for (const ref of contentRefs) {
    if (!availableKeys.has(ref)) {
      return {
        ok: false,
        status: 422,
        code: 'VALIDATION_ERROR',
        message: `Inline image reference "${ref}" does not match any uploaded image file.`,
      }
    }
  }

  const fileFingerprints: string[] = []

  if (validatedCover && coverFile) {
    const uploaded = await uploadValidatedImageToStorage({
      token,
      ctx,
      file: validatedCover,
      kind: 'cover',
      logPath,
    })
    if (!uploaded.ok) {
      return {
        ok: false,
        status: uploaded.status,
        code: uploaded.code,
        message: uploaded.message,
        rateLimit: uploaded.rate_limit,
      }
    }
    body.cover_image_url = uploaded.url
    fileFingerprints.push(`cover:${coverFile.name}:${coverFile.size}`)
  }

  if (validatedInlines.length > 0) {
    const inlineUrlMap = new Map<string, string>()

    for (const item of validatedInlines) {
      const uploaded = await uploadValidatedImageToStorage({
        token,
        ctx,
        file: item.validated,
        kind: 'inline',
        logPath,
      })
      if (!uploaded.ok) {
        return {
          ok: false,
          status: uploaded.status,
          code: uploaded.code,
          message: uploaded.message,
          rateLimit: uploaded.rate_limit,
        }
      }

      if (item.file.name) {
        inlineUrlMap.set(item.file.name, uploaded.url)
        inlineUrlMap.set(`attachment://${item.file.name}`, uploaded.url)
        inlineUrlMap.set(`cid:${item.file.name}`, uploaded.url)
      }
      if (!GENERIC_IMAGE_FIELD_NAMES.has(item.fieldName)) {
        inlineUrlMap.set(item.fieldName, uploaded.url)
        inlineUrlMap.set(`attachment://${item.fieldName}`, uploaded.url)
        inlineUrlMap.set(`cid:${item.fieldName}`, uploaded.url)
      }

      fileFingerprints.push(`inline:${item.fieldName}:${item.file.name}:${item.file.size}`)
    }

    if (body.content) {
      const substituted = replaceTiptapInlineImageSrcs(body.content, inlineUrlMap)
      if (substituted.missingRef) {
        return {
          ok: false,
          status: 422,
          code: 'VALIDATION_ERROR',
          message: `Inline image reference "${substituted.missingRef}" could not be resolved.`,
        }
      }
      body.content = substituted.value
    }
  }

  const requestHash = hashRequestPayload(
    JSON.stringify({ body, files: fileFingerprints }),
  )

  return { ok: true, body, requestHash }
}
