import type { NextRequest } from 'next/server'
import { requireApiToken } from '@/lib/api/handler'
import { uploadValidatedImageToStorage, validateImageUploadFile } from '@/lib/api/mediaUpload'
import { apiError, apiSuccess } from '@/lib/api/responses/envelope'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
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

  const rawKind = typeof formData.get('kind') === 'string' ? String(formData.get('kind')).trim() : 'inline'
  const kind = (['cover', 'inline', 'logo', 'publication_cover'].includes(rawKind)
    ? rawKind
    : 'inline') as 'cover' | 'inline' | 'logo' | 'publication_cover'
  const publicationId =
    typeof formData.get('publication_id') === 'string' && String(formData.get('publication_id')).trim()
      ? String(formData.get('publication_id')).trim()
      : null

  const validated = await validateImageUploadFile(file, 'file')
  if (!validated.ok) {
    return apiError(validated.code, validated.message, {
      status: validated.status,
      requestId: auth.ctx.request_id,
    })
  }

  const uploaded = await uploadValidatedImageToStorage({
    token: auth.token,
    ctx: auth.ctx,
    file: validated,
    kind,
    publicationId,
    logPath: '/api/v1/media/upload',
  })

  if (!uploaded.ok) {
    return apiError(uploaded.code, uploaded.message, {
      status: uploaded.status,
      requestId: auth.ctx.request_id,
      rateLimit: uploaded.rate_limit,
    })
  }

  return apiSuccess(
    {
      url: uploaded.url,
      bucket: uploaded.bucket,
      path: uploaded.path,
      kind: uploaded.kind,
      mime_type: uploaded.mime_type,
      size_bytes: uploaded.size_bytes,
    },
    {
      status: 201,
      requestId: auth.ctx.request_id,
      rateLimit: uploaded.rate_limit,
    },
  )
}
