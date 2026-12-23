import { isSupabaseConfigured, supabase } from '@/lib/supabase'

export const AVATARS_BUCKET = 'avatars'
export const PUBLICATION_ASSETS_BUCKET = 'publication-assets'
export const ARTICLE_IMAGES_BUCKET = 'article-images'

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_PUBLICATION_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB
const MAX_AVATAR_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB (matches avatars bucket limit)

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export function validateImageFile(file: File, maxBytes = MAX_PUBLICATION_IMAGE_BYTES): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Please choose a PNG, JPEG, WebP, or GIF image.'
  }
  if (file.size > maxBytes) {
    return `Image must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`
  }
  return null
}

export function validateAvatarFile(file: File): string | null {
  return validateImageFile(file, MAX_AVATAR_IMAGE_BYTES)
}

/**
 * Extracts the storage object path from a public URL belonging to `bucket`.
 * Returns `null` for external URLs or URLs from other buckets so deletion stays safe.
 */
export function extractStoragePath(publicUrl: string | null | undefined, bucket: string): string | null {
  if (!publicUrl) return null
  const marker = `/storage/v1/object/public/${bucket}/`
  const index = publicUrl.indexOf(marker)
  if (index === -1) return null
  const path = publicUrl.slice(index + marker.length).split('?')[0]
  return path ? decodeURIComponent(path) : null
}

export async function uploadPublicationAsset(
  publicationId: string,
  kind: 'logo' | 'cover',
  file: File,
): Promise<{ publicUrl?: string; path?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Storage is not configured.' }
  }

  const validationError = validateImageFile(file)
  if (validationError) return { error: validationError }

  const ext = EXTENSION_BY_MIME[file.type] ?? 'png'
  const path = `${publicationId}/${kind}-${Date.now()}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from(PUBLICATION_ASSETS_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) {
    return { error: 'Unable to upload image. Ensure you have owner or admin access.' }
  }

  const { data } = supabase.storage.from(PUBLICATION_ASSETS_BUCKET).getPublicUrl(path)
  return { publicUrl: data.publicUrl, path }
}

/**
 * Best-effort cleanup of an obsolete publication asset inside `publication-assets`.
 * Silently ignores external URLs so user-supplied external links are never affected.
 */
export async function deletePublicationAssetByUrl(
  publicUrl: string | null | undefined,
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return
  const path = extractStoragePath(publicUrl, PUBLICATION_ASSETS_BUCKET)
  if (!path) return

  await supabase.storage
    .from(PUBLICATION_ASSETS_BUCKET)
    .remove([path])
    .catch(() => {})
}

export async function uploadArticleImage(
  userId: string,
  kind: 'cover' | 'inline',
  file: File,
): Promise<{ publicUrl?: string; path?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Storage is not configured.' }
  }

  const validationError = validateImageFile(file)
  if (validationError) return { error: validationError }

  const ext = EXTENSION_BY_MIME[file.type] ?? 'png'
  const random = Math.random().toString(36).slice(2, 8)
  const path = `${userId}/${kind}-${Date.now()}-${random}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from(ARTICLE_IMAGES_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) {
    return { error: 'Unable to upload image. Ensure you are signed in and the image is under 10 MB.' }
  }

  const { data } = supabase.storage.from(ARTICLE_IMAGES_BUCKET).getPublicUrl(path)
  return { publicUrl: data.publicUrl, path }
}

export async function deleteArticleImageByUrl(
  publicUrl: string | null | undefined,
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return
  const path = extractStoragePath(publicUrl, ARTICLE_IMAGES_BUCKET)
  if (!path) return

  await supabase.storage
    .from(ARTICLE_IMAGES_BUCKET)
    .remove([path])
    .catch(() => {})
}

export async function uploadUserAvatar(
  userId: string,
  file: File,
): Promise<{ publicUrl?: string; path?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase Storage is not configured.' }
  }

  const validationError = validateAvatarFile(file)
  if (validationError) return { error: validationError }

  const ext = EXTENSION_BY_MIME[file.type] ?? 'png'
  const random = Math.random().toString(36).slice(2, 8)
  const path = `${userId}/avatar-${Date.now()}-${random}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from(AVATARS_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) {
    return { error: 'Unable to upload profile picture. Ensure you are signed in and the image is 5 MB or smaller.' }
  }

  const { data } = supabase.storage.from(AVATARS_BUCKET).getPublicUrl(path)
  return { publicUrl: data.publicUrl, path }
}

export async function deleteUserAvatarByUrl(
  publicUrl: string | null | undefined,
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return
  const path = extractStoragePath(publicUrl, AVATARS_BUCKET)
  if (!path) return

  await supabase.storage
    .from(AVATARS_BUCKET)
    .remove([path])
    .catch(() => {})
}
