import type { NextRequest } from 'next/server'
import { API_MAX_IMAGE_BYTES, EXTENSION_BY_MIME } from '@/lib/api/constants'
import { requireApiToken } from '@/lib/api/handler'
import { apiError, apiSuccess, gatewayToResponse } from '@/lib/api/responses/envelope'
import { callApiGateway, createServerStorageAdminClient } from '@/lib/api/supabaseGateway'
import {
  buildSafeStoragePath,
  detectImageMimeFromBytes,
  isAllowedImageMime,
} from '@/lib/api/validation/requests'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const startMs = Date.now()
  const auth = await requireApiToken(request)
  if (!auth.ok) return auth.response

  const contentType = request.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return apiError('BAD_REQUEST', 'Upload requests must use multipart/form-data with a "file" field.', {
      status: 400,
      requestId: auth.ctx.request_id,
    })
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return apiError('BAD_REQUEST', 'Unable to parse multipart form data.', {
      status: 400,
      requestId: auth.ctx.request_id,
    })
  }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return apiError('VALIDATION_ERROR', 'A "file" image field is required.', {
      status: 422,
      requestId: auth.ctx.request_id,
    })
  }

  if (file.size <= 0) {
    return apiError('VALIDATION_ERROR', 'Uploaded file is empty.', {
      status: 422,
      requestId: auth.ctx.request_id,
    })
  }

  if (file.size > API_MAX_IMAGE_BYTES) {
    return apiError('PAYLOAD_TOO_LARGE', 'Image file exceeds the 10 MB upload limit.', {
      status: 413,
      requestId: auth.ctx.request_id,
    })
  }

  const rawKind = typeof formData.get('kind') === 'string' ? String(formData.get('kind')).trim() : 'inline'
  const kind = ['cover', 'inline', 'logo', 'publication_cover'].includes(rawKind) ? rawKind : 'inline'
  const publicationId =
    typeof formData.get('publication_id') === 'string' && String(formData.get('publication_id')).trim()
      ? String(formData.get('publication_id')).trim()
      : null

  const bytes = new Uint8Array(await file.arrayBuffer())
  const detectedMime = detectImageMimeFromBytes(bytes)
  if (!detectedMime || !isAllowedImageMime(detectedMime)) {
    return apiError(
      'VALIDATION_ERROR',
      'Unsupported image format. Only PNG, JPEG, WebP, and GIF images are allowed.',
      { status: 422, requestId: auth.ctx.request_id },
    )
  }

  if (file.type && isAllowedImageMime(file.type) && file.type !== detectedMime) {
    return apiError(
      'VALIDATION_ERROR',
      'Declared Content-Type does not match actual image file contents.',
      { status: 422, requestId: auth.ctx.request_id },
    )
  }

  // Authenticate token, verify media:write scope, rate limit, and publication admin role
  const prep = await callApiGateway(auth.token, 'media.prepare', {
    ...auth.ctx,
    publication_id: publicationId,
    kind,
  })

  if (!prep.ok || !prep.data || typeof prep.data !== 'object') {
    return gatewayToResponse(prep, auth.ctx.request_id)
  }

  const prepData = prep.data as {
    user_id: string
    bucket: 'article-images' | 'publication-assets'
    publication_id?: string
  }

  const adminClient = createServerStorageAdminClient()
  if (!adminClient) {
    return apiError(
      'STORAGE_SERVER_KEY_MISSING',
      'Headless API media uploads require SUPABASE_SERVICE_ROLE_KEY in the server environment (never exposed to the browser).',
      {
        status: 503,
        requestId: auth.ctx.request_id,
        rateLimit: prep.rate_limit,
      },
    )
  }

  const ext = EXTENSION_BY_MIME[detectedMime] || 'png'
  const folder = prepData.bucket === 'publication-assets' && prepData.publication_id
    ? prepData.publication_id
    : prepData.user_id
  const storagePath = buildSafeStoragePath(folder, kind, ext)

  const { error: uploadError } = await adminClient.storage
    .from(prepData.bucket)
    .upload(storagePath, bytes, {
      contentType: detectedMime,
      cacheControl: '3600',
      upsert: false,
    })

  if (uploadError) {
    await callApiGateway(auth.token, 'log.record', {
      request_id: auth.ctx.request_id,
      client_id: auth.ctx.client_id,
      log_method: 'POST',
      log_path: '/api/v1/media/upload',
      log_action: 'media.upload',
      log_status: 500,
      log_error_code: 'UPLOAD_FAILED',
      duration_ms: Date.now() - startMs,
    })

    return apiError('UPLOAD_FAILED', 'Unable to upload image to storage.', {
      status: 500,
      requestId: auth.ctx.request_id,
      rateLimit: prep.rate_limit,
    })
  }

  const { data: pubData } = adminClient.storage.from(prepData.bucket).getPublicUrl(storagePath)

  await callApiGateway(auth.token, 'log.record', {
    request_id: auth.ctx.request_id,
    client_id: auth.ctx.client_id,
    log_method: 'POST',
    log_path: '/api/v1/media/upload',
    log_action: 'media.upload',
    log_status: 201,
    duration_ms: Date.now() - startMs,
  })

  return apiSuccess(
    {
      url: pubData.publicUrl,
      bucket: prepData.bucket,
      path: storagePath,
      kind,
      mime_type: detectedMime,
      size_bytes: file.size,
    },
    {
      status: 201,
      requestId: auth.ctx.request_id,
      rateLimit: prep.rate_limit,
    },
  )
}
