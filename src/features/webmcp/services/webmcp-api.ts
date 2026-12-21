import { ARTICLE_IMAGES_BUCKET, extractStoragePath, PUBLICATION_ASSETS_BUCKET, uploadArticleImage } from '@/lib/storage'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectImageMimeFromBytes,
  MAX_IMAGE_UPLOAD_BYTES,
} from '@/features/webmcp/schemas/tool-schemas'

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export interface UploadedImageItem {
  name: string
  path: string
  public_url: string
  size_bytes: number | null
  created_at: string | null
}

/**
 * Verifies the current authenticated user ID strictly from Supabase Auth
 * (never trusting agent-supplied user IDs).
 */
export async function requireAuthenticatedSessionUserId(): Promise<string | null> {
  if (!isSupabaseConfigured || !supabase) return null
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) return null
  return user.id
}

export async function uploadBase64ArticleImage(input: {
  base64Data: string
  declaredMime: string
  kind: 'cover' | 'inline'
}): Promise<{ publicUrl?: string; path?: string; mimeType?: string; sizeBytes?: number; error?: string }> {
  const userId = await requireAuthenticatedSessionUserId()
  if (!userId) return { error: 'Authentication required.' }

  const raw = input.base64Data.includes(',')
    ? input.base64Data.slice(input.base64Data.indexOf(',') + 1)
    : input.base64Data

  let binary: string
  try {
    binary = atob(raw.replace(/\s+/g, ''))
  } catch {
    return { error: 'Invalid base64 image data.' }
  }

  if (binary.length === 0) return { error: 'Image payload is empty.' }
  if (binary.length > MAX_IMAGE_UPLOAD_BYTES) {
    return { error: 'Image exceeds maximum allowed size of 10 MB.' }
  }

  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }

  const detectedMime = detectImageMimeFromBytes(bytes)
  if (
    !detectedMime ||
    !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(detectedMime)
  ) {
    return { error: 'Only valid PNG, JPEG, WebP, or GIF images are allowed.' }
  }

  if (input.declaredMime && input.declaredMime !== detectedMime) {
    return { error: 'Declared mime_type does not match actual image contents.' }
  }

  const ext = EXTENSION_BY_MIME[detectedMime] || 'png'
  const file = new File([bytes], `agent-${input.kind}.${ext}`, { type: detectedMime })
  const res = await uploadArticleImage(userId, input.kind, file)
  if (res.error || !res.publicUrl) {
    return { error: res.error || 'Unable to upload image.' }
  }

  return {
    publicUrl: res.publicUrl,
    path: res.path,
    mimeType: detectedMime,
    sizeBytes: file.size,
  }
}

export async function listMyUploadedImages(): Promise<{ images: UploadedImageItem[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { images: [], error: 'Supabase is not configured.' }
  }

  const userId = await requireAuthenticatedSessionUserId()
  if (!userId) return { images: [], error: 'Authentication required.' }

  const { data, error } = await supabase.storage
    .from(ARTICLE_IMAGES_BUCKET)
    .list(userId, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } })

  if (error) {
    return { images: [], error: 'Unable to list uploaded images.' }
  }

  const images: UploadedImageItem[] = []
  for (const item of data ?? []) {
    if (!item.name || item.name === '.emptyFolderPlaceholder') continue
    const path = `${userId}/${item.name}`
    const { data: pub } = supabase.storage.from(ARTICLE_IMAGES_BUCKET).getPublicUrl(path)
    const meta = item.metadata as { size?: number } | null
    images.push({
      name: item.name,
      path,
      public_url: pub.publicUrl,
      size_bytes: typeof meta?.size === 'number' ? meta.size : null,
      created_at: item.created_at ?? null,
    })
  }

  return { images }
}

/**
 * Ensures set_cover_image only accepts images stored inside the authenticated
 * user's own `article-images` folder or a publication folder they own/admin.
 * Rejects arbitrary untrusted remote URLs.
 */
export async function isTrustedUserStorageUrl(
  imageUrl: string,
  userId: string,
): Promise<boolean> {
  const articlePath = extractStoragePath(imageUrl, ARTICLE_IMAGES_BUCKET)
  if (articlePath) {
    return articlePath.startsWith(`${userId}/`) && !articlePath.includes('..')
  }

  const pubPath = extractStoragePath(imageUrl, PUBLICATION_ASSETS_BUCKET)
  if (pubPath && !pubPath.includes('..') && supabase) {
    const pubId = pubPath.split('/')[0]
    if (!pubId) return false
    const { data } = await supabase
      .from('publication_members')
      .select('role')
      .eq('publication_id', pubId)
      .eq('user_id', userId)
      .maybeSingle()
    return data?.role === 'owner' || data?.role === 'admin'
  }

  return false
}
