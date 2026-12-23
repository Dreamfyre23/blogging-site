import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { normalizeUsername } from '@/features/auth/utils/validation'
import type { Profile, PublicProfile } from '@/features/auth/types'
import type { Tables } from '@/types/database.types'

export type PublishedArticleSummary = Pick<
  Tables<'articles'>,
  'id' | 'slug' | 'title' | 'excerpt' | 'cover_image_url' | 'published_at' | 'publication_id' | 'author_id'
>

export interface UpdateProfileInput {
  username: string
  display_name: string
  bio: string | null
  avatar_url: string | null
  website_url: string | null
}

function mapProfileError(message: string, code?: string): string {
  const lower = message.toLowerCase()
  if (code === '23505' || lower.includes('profiles_username_unique') || lower.includes('duplicate')) {
    return 'That username is already taken. Please choose another.'
  }
  if (lower.includes('profiles_username_format')) {
    return 'Username must be 3–30 lowercase letters, numbers, hyphens, or underscores.'
  }
  if (lower.includes('avatar_url_format') || lower.includes('website_url_format')) {
    return 'URLs must begin with http:// or https://.'
  }
  return 'Unable to save profile changes right now. Please try again.'
}

export async function getProfileById(
  userId: string,
): Promise<{ profile: Profile | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { profile: null, error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, bio, avatar_url, website_url, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    return { profile: null, error: 'Unable to load profile.' }
  }

  return { profile: data }
}

export async function getPublicProfileByUsername(
  username: string,
): Promise<{ profile: PublicProfile | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { profile: null, error: 'Supabase is not configured.' }
  }

  const normalized = normalizeUsername(username.replace(/^@/, ''))
  if (!normalized) {
    return { profile: null }
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, bio, avatar_url, website_url, created_at')
    .eq('username', normalized)
    .maybeSingle()

  if (error) {
    return { profile: null, error: 'Unable to load author profile.' }
  }

  return { profile: data }
}

export async function isUsernameAvailable(
  username: string,
  excludeUserId?: string,
): Promise<{ available: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { available: false, error: 'Supabase is not configured.' }
  }

  const normalized = normalizeUsername(username)
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', normalized)
    .maybeSingle()

  if (error) {
    return { available: false, error: 'Unable to verify username availability.' }
  }

  if (!data) return { available: true }
  if (excludeUserId && data.id === excludeUserId) return { available: true }
  return { available: false }
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<{ profile: Profile | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { profile: null, error: 'Supabase is not configured.' }
  }

  const normalizedUsername = normalizeUsername(input.username)

  const availability = await isUsernameAvailable(normalizedUsername, userId)
  if (availability.error) {
    return { profile: null, error: availability.error }
  }
  if (!availability.available) {
    return { profile: null, error: 'That username is already taken. Please choose another.' }
  }

  // Note: RLS enforces `auth.uid() = id`; userId is matched solely to scope the user's own row.
  const { data, error } = await supabase
    .from('profiles')
    .update({
      username: normalizedUsername,
      display_name: input.display_name.trim(),
      bio: input.bio?.trim() || null,
      avatar_url: input.avatar_url?.trim() || null,
      website_url: input.website_url?.trim() || null,
    })
    .eq('id', userId)
    .select('id, username, display_name, bio, avatar_url, website_url, created_at, updated_at')
    .single()

  if (error) {
    return { profile: null, error: mapProfileError(error.message, error.code) }
  }

  return { profile: data }
}

export async function updateProfileAvatar(
  userId: string,
  avatarUrl: string | null,
): Promise<{ profile: Profile | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { profile: null, error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      avatar_url: avatarUrl?.trim() || null,
    })
    .eq('id', userId)
    .select('id, username, display_name, bio, avatar_url, website_url, created_at, updated_at')
    .single()

  if (error) {
    return { profile: null, error: mapProfileError(error.message, error.code) }
  }

  return { profile: data }
}

export async function getPublishedArticlesByAuthorId(
  authorId: string,
): Promise<{ articles: PublishedArticleSummary[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { articles: [] }
  }

  const { data, error } = await supabase
    .from('articles')
    .select('id, slug, title, excerpt, cover_image_url, published_at, publication_id, author_id')
    .eq('author_id', authorId)
    .eq('status', 'published')
    .eq('visibility', 'public')
    .order('published_at', { ascending: false })

  if (error) {
    return { articles: [], error: 'Unable to load published articles.' }
  }

  return { articles: data ?? [] }
}
