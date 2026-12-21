import { getArticleForEdit, updateArticleDraft } from '@/features/editor/services/articleEditorService'
import {
  asOptionalString,
  EMPTY_SCHEMA,
  isValidHttpUrl,
  isValidUuid,
  SET_COVER_IMAGE_SCHEMA,
  UPLOAD_IMAGE_SCHEMA,
} from '@/features/webmcp/schemas/tool-schemas'
import {
  isTrustedUserStorageUrl,
  listMyUploadedImages,
  requireAuthenticatedSessionUserId,
  uploadBase64ArticleImage,
} from '@/features/webmcp/services/webmcp-api'
import {
  errResult,
  okResult,
  type WebMCPToolContext,
  type WebMCPToolDefinition,
} from '@/features/webmcp/types'

export function createMediaTools(ctx: WebMCPToolContext): WebMCPToolDefinition[] {
  return [
    {
      name: 'upload_article_image',
      description: 'Upload a PNG, JPEG, WebP, or GIF image (max 10 MB, magic-byte verified) to your permitted article-images Supabase Storage folder.',
      category: 'media',
      requiredPermissions: 'Authenticated user (writes only to your own storage folder under RLS).',
      exampleInput: {
        base64_data: 'data:image/png;base64,...',
        mime_type: 'image/png',
        kind: 'cover',
      },
      expectedResult: 'Public URL, storage path, verified MIME type, and file size.',
      inputSchema: UPLOAD_IMAGE_SCHEMA,
      annotations: { readOnlyHint: false },
      async execute(input) {
        ctx.onToolInvoked('upload_article_image')
        const base64Data = asOptionalString(input.base64_data)
        const mimeType = asOptionalString(input.mime_type) ?? ''
        const kind = input.kind === 'cover' ? 'cover' : 'inline'

        if (!base64Data) {
          return errResult('VALIDATION_ERROR', 'base64_data is required.')
        }

        const res = await uploadBase64ArticleImage({
          base64Data,
          declaredMime: mimeType,
          kind,
        })
        if (res.error || !res.publicUrl) {
          return errResult('UPLOAD_FAILED', res.error || 'Image upload failed.')
        }

        return okResult({
          url: res.publicUrl,
          path: res.path,
          mime_type: res.mimeType,
          size_bytes: res.sizeBytes,
        })
      },
    },
    {
      name: 'set_cover_image',
      description: 'Set an already-uploaded image from your permitted Supabase Storage folder as an article cover image. Rejects arbitrary remote URLs.',
      category: 'media',
      requiredPermissions: 'Authenticated article author/editor plus ownership of the referenced storage image.',
      exampleInput: {
        article_id: '00000000-0000-0000-0000-000000000000',
        image_url: 'https://<project>.supabase.co/storage/v1/object/public/article-images/<userId>/cover.png',
      },
      expectedResult: 'Updated article cover_image_url.',
      inputSchema: SET_COVER_IMAGE_SCHEMA,
      annotations: { readOnlyHint: false },
      async execute(input) {
        ctx.onToolInvoked('set_cover_image')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }
        const imageUrl = asOptionalString(input.image_url)
        if (!imageUrl || !isValidHttpUrl(imageUrl)) {
          return errResult('VALIDATION_ERROR', 'image_url must be a valid http(s) URL.')
        }

        const trusted = await isTrustedUserStorageUrl(imageUrl, userId)
        if (!trusted) {
          return errResult(
            'UNTRUSTED_IMAGE_URL',
            'image_url must point to an image uploaded to your own article-images folder or a publication you own/admin.',
          )
        }

        const existing = await getArticleForEdit(input.article_id)
        if (existing.error) return errResult('FORBIDDEN', existing.error)
        if (!existing.draft) return errResult('NOT_FOUND', 'Article not found.')

        const d = existing.draft
        const updated = await updateArticleDraft(input.article_id, {
          title: d.title,
          slug: d.slug,
          excerpt: d.excerpt,
          content: d.content,
          coverImageUrl: imageUrl,
          publicationId: d.publicationId,
          categoryId: d.categoryId,
          visibility: d.visibility,
          tags: d.tags,
          seoTitle: d.seoTitle,
          seoDescription: d.seoDescription,
          canonicalUrl: d.canonicalUrl,
        })
        if (updated.error) return errResult('UPDATE_FAILED', updated.error)
        return okResult({ article_id: input.article_id, cover_image_url: imageUrl })
      },
    },
    {
      name: 'list_uploaded_images',
      description: 'List images uploaded inside the signed-in user’s own article-images storage folder.',
      category: 'media',
      requiredPermissions: 'Authenticated user (scoped exclusively to your own folder).',
      exampleInput: {},
      expectedResult: 'Array of uploaded image metadata objects and public URLs.',
      inputSchema: EMPTY_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute() {
        ctx.onToolInvoked('list_uploaded_images')
        const res = await listMyUploadedImages()
        if (res.error) return errResult('QUERY_FAILED', res.error)
        return okResult({ images: res.images })
      },
    },
  ]
}
