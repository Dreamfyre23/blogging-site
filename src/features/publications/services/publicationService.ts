import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { PublicationRole, TablesUpdate } from '@/types/database.types'
import type {
  CreatePublicationInput,
  PublicationMemberWithProfile,
  PublicationRecord,
  PublicationWithRole,
  PublicPublicationArticle,
  PublicPublicationData,
  UpdatePublicationInput,
} from '@/features/publications/types'

function mapPublicationError(message: string, code?: string): string {
  const lower = message.toLowerCase()
  if (code === '23505' || lower.includes('publications_slug_unique') || lower.includes('duplicate')) {
    return 'That publication URL slug is already taken. Please choose another.'
  }
  if (code === '42501' || lower.includes('permission') || lower.includes('row-level security')) {
    return 'You do not have permission to perform this action.'
  }
  if (lower.includes('last owner')) {
    return 'Cannot remove or demote the last owner of a publication.'
  }
  if (lower.includes('slug_format')) {
    return 'Slug must be 3–60 lowercase letters, numbers, or hyphens.'
  }
  if (lower.includes('url_format')) {
    return 'URLs must begin with http:// or https://.'
  }
  return 'Unable to complete the request right now. Please try again.'
}

export async function isPublicationSlugAvailable(
  slug: string,
  excludePublicationId?: string,
): Promise<{ available: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { available: false, error: 'Supabase is not configured.' }
  }

  const normalized = slug.trim().toLowerCase()
  const { data, error } = await supabase
    .from('publications')
    .select('id')
    .eq('slug', normalized)
    .maybeSingle()

  if (error) {
    return { available: false, error: 'Unable to verify slug availability.' }
  }

  if (!data) return { available: true }
  if (excludePublicationId && data.id === excludePublicationId) return { available: true }
  return { available: false }
}

export async function createPublication(
  input: CreatePublicationInput,
): Promise<{ publication: PublicationRecord | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { publication: null, error: 'Supabase is not configured.' }
  }

  const normalizedSlug = input.slug.trim().toLowerCase()
  const slugCheck = await isPublicationSlugAvailable(normalizedSlug)
  if (slugCheck.error) return { publication: null, error: slugCheck.error }
  if (!slugCheck.available) {
    return {
      publication: null,
      error: 'That publication URL slug is already taken. Please choose another.',
    }
  }

  // Uses server-side RPC so owner_id is derived strictly from auth.uid()
  // and initial owner membership is added atomically by trigger.
  const { data, error } = await supabase.rpc('create_publication', {
    p_name: input.name.trim(),
    p_slug: normalizedSlug,
    p_description: input.description?.trim() || undefined,
    p_website_url: input.websiteUrl?.trim() || undefined,
    p_logo_url: input.logoUrl?.trim() || undefined,
    p_cover_image_url: input.coverImageUrl?.trim() || undefined,
  })

  if (error) {
    return { publication: null, error: mapPublicationError(error.message, error.code) }
  }

  return { publication: data as PublicationRecord }
}

export async function getMyPublications(
  userId: string,
): Promise<{ items: PublicationWithRole[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { items: [], error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('publication_members')
    .select(
      'role, joined_at, publication:publications(id, owner_id, name, slug, description, website_url, logo_url, cover_image_url, created_at, updated_at)',
    )
    .eq('user_id', userId)
    .order('joined_at', { ascending: false })

  if (error) {
    return { items: [], error: 'Unable to load your publications.' }
  }

  const items: PublicationWithRole[] = []
  for (const row of data ?? []) {
    const pub = Array.isArray(row.publication) ? row.publication[0] : row.publication
    if (pub) {
      items.push({
        publication: pub as PublicationRecord,
        role: row.role as PublicationRole,
        joinedAt: row.joined_at,
      })
    }
  }

  return { items }
}

export async function getPublicationForMember(
  publicationId: string,
  userId: string,
): Promise<{ item: PublicationWithRole | null; notFound?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { item: null, error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('publication_members')
    .select(
      'role, joined_at, publication:publications(id, owner_id, name, slug, description, website_url, logo_url, cover_image_url, created_at, updated_at)',
    )
    .eq('publication_id', publicationId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    return { item: null, error: 'Unable to load publication details.' }
  }

  if (!data) {
    return { item: null, notFound: true }
  }

  const pub = Array.isArray(data.publication) ? data.publication[0] : data.publication
  if (!pub) {
    return { item: null, notFound: true }
  }

  return {
    item: {
      publication: pub as PublicationRecord,
      role: data.role as PublicationRole,
      joinedAt: data.joined_at,
    },
  }
}

export async function updatePublication(
  publicationId: string,
  input: UpdatePublicationInput,
): Promise<{ publication: PublicationRecord | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { publication: null, error: 'Supabase is not configured.' }
  }

  const normalizedSlug = input.slug.trim().toLowerCase()
  const slugCheck = await isPublicationSlugAvailable(normalizedSlug, publicationId)
  if (slugCheck.error) return { publication: null, error: slugCheck.error }
  if (!slugCheck.available) {
    return {
      publication: null,
      error: 'That publication URL slug is already taken. Please choose another.',
    }
  }

  const patch: TablesUpdate<'publications'> = {
    name: input.name.trim(),
    slug: normalizedSlug,
    description: input.description?.trim() || null,
    website_url: input.websiteUrl?.trim() || null,
  }
  if (input.logoUrl !== undefined) {
    patch.logo_url = input.logoUrl
  }
  if (input.coverImageUrl !== undefined) {
    patch.cover_image_url = input.coverImageUrl
  }

  const { data, error } = await supabase
    .from('publications')
    .update(patch)
    .eq('id', publicationId)
    .select('id, owner_id, name, slug, description, website_url, logo_url, cover_image_url, created_at, updated_at')
    .single()

  if (error) {
    return { publication: null, error: mapPublicationError(error.message, error.code) }
  }

  return { publication: data as PublicationRecord }
}

export async function updatePublicationImage(
  publicationId: string,
  field: 'logo_url' | 'cover_image_url',
  url: string | null,
): Promise<{ publication: PublicationRecord | null; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { publication: null, error: 'Supabase is not configured.' }
  }

  const patch: TablesUpdate<'publications'> =
    field === 'logo_url' ? { logo_url: url } : { cover_image_url: url }

  const { data, error } = await supabase
    .from('publications')
    .update(patch)
    .eq('id', publicationId)
    .select('id, owner_id, name, slug, description, website_url, logo_url, cover_image_url, created_at, updated_at')
    .single()

  if (error) {
    return { publication: null, error: mapPublicationError(error.message, error.code) }
  }

  return { publication: data as PublicationRecord }
}

export async function deletePublication(publicationId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const { error } = await supabase.from('publications').delete().eq('id', publicationId)
  if (error) {
    return { error: mapPublicationError(error.message, error.code) }
  }

  return {}
}

export async function getPublicationMembers(
  publicationId: string,
): Promise<{ members: PublicationMemberWithProfile[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { members: [], error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('publication_members')
    .select(
      'id, publication_id, user_id, role, joined_at, profile:profiles(id, username, display_name, avatar_url)',
    )
    .eq('publication_id', publicationId)
    .order('joined_at', { ascending: true })

  if (error) {
    return { members: [], error: 'Unable to load publication members.' }
  }

  const members: PublicationMemberWithProfile[] = []
  for (const row of data ?? []) {
    const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile
    if (profile) {
      members.push({
        id: row.id,
        publicationId: row.publication_id,
        userId: row.user_id,
        role: row.role as PublicationRole,
        joinedAt: row.joined_at,
        profile,
      })
    }
  }

  // Sort by role hierarchy
  const rank: Record<PublicationRole, number> = {
    owner: 0,
    admin: 1,
    editor: 2,
    author: 3,
    contributor: 4,
  }
  members.sort((a, b) => rank[a.role] - rank[b.role])

  return { members }
}

export async function updateMemberRole(
  membershipId: string,
  newRole: Exclude<PublicationRole, 'owner'>,
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const { error } = await supabase
    .from('publication_members')
    .update({ role: newRole })
    .eq('id', membershipId)

  if (error) {
    return { error: mapPublicationError(error.message, error.code) }
  }

  return {}
}

export async function removePublicationMember(membershipId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const { error } = await supabase.from('publication_members').delete().eq('id', membershipId)
  if (error) {
    return { error: mapPublicationError(error.message, error.code) }
  }

  return {}
}

export async function getPublicPublicationBySlug(
  slug: string,
): Promise<{ data: PublicPublicationData | null; notFound?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: 'Supabase is not configured.' }
  }

  const { data: pub, error: pubError } = await supabase
    .from('publications')
    .select('id, name, slug, description, website_url, logo_url, cover_image_url, created_at')
    .eq('slug', slug.trim().toLowerCase())
    .maybeSingle()

  if (pubError) {
    return { data: null, error: 'Unable to load publication.' }
  }

  if (!pub) {
    return { data: null, notFound: true }
  }

  const [categoriesRes, articlesRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name, slug, description')
      .eq('publication_id', pub.id)
      .order('name', { ascending: true }),
    supabase
      .from('articles')
      .select(
        'id, slug, title, excerpt, cover_image_url, published_at, author:profiles(id, username, display_name, avatar_url)',
      )
      .eq('publication_id', pub.id)
      .eq('status', 'published')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false }),
  ])

  const articles: PublicPublicationArticle[] = []
  const authorMap = new Map<string, PublicPublicationArticle['author']>()

  for (const row of articlesRes.data ?? []) {
    const author = Array.isArray(row.author) ? row.author[0] : row.author
    if (author) {
      articles.push({
        id: row.id,
        slug: row.slug,
        title: row.title,
        excerpt: row.excerpt,
        cover_image_url: row.cover_image_url,
        published_at: row.published_at,
        author,
      })
      if (!authorMap.has(author.id)) {
        authorMap.set(author.id, author)
      }
    }
  }

  return {
    data: {
      publication: pub,
      categories: categoriesRes.data ?? [],
      articles,
      authors: Array.from(authorMap.values()),
    },
  }
}

export async function getPublicationArticleCounts(
  publicationId: string,
): Promise<{ total: number; published: number; drafts: number }> {
  if (!isSupabaseConfigured || !supabase) {
    return { total: 0, published: 0, drafts: 0 }
  }

  const { data } = await supabase
    .from('articles')
    .select('status')
    .eq('publication_id', publicationId)

  const rows = data ?? []
  return {
    total: rows.length,
    published: rows.filter((r) => r.status === 'published').length,
    drafts: rows.filter((r) => r.status === 'draft').length,
  }
}
