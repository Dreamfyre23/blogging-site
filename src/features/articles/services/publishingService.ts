import type { JSONContent } from '@tiptap/core'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { ArticleStatus, ArticleVisibility, PublicationRole } from '@/types/database.types'
import { extractPlainTextFromJson } from '@/features/editor/utils/slug'

export interface ManagedArticleItem {
  id: string
  title: string
  slug: string
  excerpt: string | null
  status: ArticleStatus
  visibility: ArticleVisibility
  cover_image_url: string | null
  publication_id: string | null
  publication_name: string | null
  publication_slug: string | null
  category_id: string | null
  author_id: string
  author_name: string | null
  author_username: string | null
  review_note: string | null
  published_at: string | null
  scheduled_at: string | null
  submitted_at: string | null
  updated_at: string
  created_at: string
  tags: string[]
}

export interface ArticleRevisionRecord {
  id: string
  article_id: string
  editor_id: string | null
  editor_name: string | null
  title: string
  created_at: string
}

export interface ScheduledFailureRecord {
  id: string
  article_id: string
  article_title: string | null
  attempted_at: string
  error_message: string | null
}

export interface PublicationCategoryOption {
  id: string
  name: string
  slug: string
}

export const ARTICLE_STATUS_META: Record<
  ArticleStatus,
  {
    label: string
    badgeVariant: 'success' | 'warning' | 'default' | 'secondary' | 'outline'
  }
> = {
  draft: { label: 'Draft', badgeVariant: 'warning' },
  pending_review: { label: 'Pending review', badgeVariant: 'default' },
  published: { label: 'Published', badgeVariant: 'success' },
  scheduled: { label: 'Scheduled', badgeVariant: 'secondary' },
  archived: { label: 'Archived', badgeVariant: 'outline' },
}

export function canPublishDirectly(
  publicationId: string | null,
  publicationRole: PublicationRole | null,
): boolean {
  if (!publicationId) return true // Independent personal articles
  return (
    publicationRole === 'owner' ||
    publicationRole === 'admin' ||
    publicationRole === 'editor' ||
    publicationRole === 'author'
  )
}

export function canReviewSubmissions(publicationRole: PublicationRole | null): boolean {
  return (
    publicationRole === 'owner' ||
    publicationRole === 'admin' ||
    publicationRole === 'editor'
  )
}

export function validateBeforePublish(input: {
  title: string
  slug: string
  content: JSONContent
  visibility: ArticleVisibility
  scheduledAt?: string | null
}): string | null {
  if (!input.title.trim()) return 'Add an article title before publishing.'
  if (input.title.trim().length > 200) return 'Title must be 200 characters or fewer.'

  const slug = input.slug.trim().toLowerCase()
  if (!slug || !/^[a-z0-9](?:[a-z0-9-]{0,198}[a-z0-9])?$/.test(slug)) {
    return 'Enter a valid URL slug (lowercase letters, numbers, and hyphens).'
  }

  const text = extractPlainTextFromJson(input.content).trim()
  const hasMedia = JSON.stringify(input.content).includes('"type":"image"')
  if (!text && !hasMedia) {
    return 'Write some content or add an image before publishing.'
  }

  if (input.visibility !== 'public' && input.visibility !== 'unlisted') {
    return 'Select a valid visibility setting.'
  }

  if (input.scheduledAt) {
    const target = new Date(input.scheduledAt)
    if (Number.isNaN(target.getTime())) return 'Enter a valid scheduled date and time.'
    if (target.getTime() <= Date.now() + 30_000) {
      return 'Scheduled publication time must be in the future.'
    }
  }

  return null
}

function mapWorkflowError(message: string, code?: string): string {
  const lower = message.toLowerCase()
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission')) {
    return 'You do not have permission to perform this action.'
  }
  if (code === '23505' || lower.includes('unique')) {
    return 'That URL slug is already used in the selected namespace.'
  }
  if (code === '23514' || lower.includes('category')) {
    return 'Selected category does not belong to the chosen publication.'
  }
  return 'Unable to update article status right now. Please try again.'
}

export async function isArticleSlugAvailable(
  slug: string,
  namespace: { publicationId: string | null; authorId: string },
  excludeArticleId?: string | null,
): Promise<{ available: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { available: false, error: 'Supabase is not configured.' }
  }

  const normalized = slug.trim().toLowerCase()
  let query = supabase.from('articles').select('id').eq('slug', normalized)

  if (namespace.publicationId) {
    query = query.eq('publication_id', namespace.publicationId)
  } else {
    query = query.is('publication_id', null).eq('author_id', namespace.authorId)
  }

  const { data, error } = await query.maybeSingle()
  if (error) return { available: false, error: 'Unable to check slug uniqueness.' }
  if (!data) return { available: true }
  if (excludeArticleId && data.id === excludeArticleId) return { available: true }
  return { available: false }
}

export async function getPublicationCategories(
  publicationId: string,
): Promise<PublicationCategoryOption[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data } = await supabase
    .from('categories')
    .select('id, name, slug')
    .eq('publication_id', publicationId)
    .order('name', { ascending: true })
  return data ?? []
}

export async function publishArticleNow(
  articleId: string,
  visibility: ArticleVisibility,
): Promise<{ publishedAt?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }

  const nowIso = new Date().toISOString()
  const { data, error } = await supabase
    .from('articles')
    .update({
      status: 'published',
      visibility,
      published_at: nowIso,
      scheduled_at: null,
      review_note: null,
    })
    .eq('id', articleId)
    .select('published_at')
    .single()

  if (error || !data) {
    return { error: mapWorkflowError(error?.message ?? 'Publish failed', error?.code) }
  }

  return { publishedAt: data.published_at ?? nowIso }
}

export async function scheduleArticle(
  articleId: string,
  scheduledAtIso: string,
  visibility: ArticleVisibility,
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }

  const { error } = await supabase
    .from('articles')
    .update({
      status: 'scheduled',
      visibility,
      scheduled_at: scheduledAtIso,
      review_note: null,
    })
    .eq('id', articleId)

  if (error) return { error: mapWorkflowError(error.message, error.code) }
  return {}
}

export async function submitArticleForReview(articleId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }

  const { error } = await supabase
    .from('articles')
    .update({
      status: 'pending_review',
      scheduled_at: null,
      review_note: null,
    })
    .eq('id', articleId)

  if (error) return { error: mapWorkflowError(error.message, error.code) }
  return {}
}

export async function requestArticleChanges(
  articleId: string,
  reviewNote: string,
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }

  const { error } = await supabase
    .from('articles')
    .update({
      status: 'draft',
      review_note: reviewNote.trim() || 'Changes requested by editor.',
    })
    .eq('id', articleId)

  if (error) return { error: mapWorkflowError(error.message, error.code) }
  return {}
}

export async function unpublishArticle(articleId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }

  const { error } = await supabase
    .from('articles')
    .update({
      status: 'draft',
      scheduled_at: null,
    })
    .eq('id', articleId)

  if (error) return { error: mapWorkflowError(error.message, error.code) }
  return {}
}

export async function archiveArticle(articleId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }

  const { error } = await supabase
    .from('articles')
    .update({
      status: 'archived',
      scheduled_at: null,
    })
    .eq('id', articleId)

  if (error) return { error: mapWorkflowError(error.message, error.code) }
  return {}
}

export async function getArticleRevisions(
  articleId: string,
): Promise<{ revisions: ArticleRevisionRecord[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { revisions: [], error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('article_revisions')
    .select('id, article_id, editor_id, title, created_at, editor:profiles(display_name)')
    .eq('article_id', articleId)
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    return { revisions: [], error: 'Unable to load revision history.' }
  }

  const revisions: ArticleRevisionRecord[] = (data ?? []).map((row) => {
    const ed = Array.isArray(row.editor) ? row.editor[0] : row.editor
    return {
      id: row.id,
      article_id: row.article_id,
      editor_id: row.editor_id,
      editor_name: ed?.display_name ?? null,
      title: row.title,
      created_at: row.created_at,
    }
  })

  return { revisions }
}

export async function getScheduledPublishFailures(): Promise<ScheduledFailureRecord[]> {
  if (!isSupabaseConfigured || !supabase) return []

  const { data } = await supabase
    .from('scheduled_publish_logs')
    .select('id, article_id, attempted_at, error_message, article:articles(title)')
    .eq('status', 'failed')
    .order('attempted_at', { ascending: false })
    .limit(10)

  return (data ?? []).map((row) => {
    const art = Array.isArray(row.article) ? row.article[0] : row.article
    return {
      id: row.id,
      article_id: row.article_id,
      article_title: art?.title ?? null,
      attempted_at: row.attempted_at,
      error_message: row.error_message,
    }
  })
}

export async function listManageableArticles(params: {
  authorId?: string
  includeEditablePublications?: boolean
  status?: ArticleStatus | 'all'
  search?: string
  sort?: 'updated_desc' | 'updated_asc' | 'published_desc'
  page?: number
  pageSize?: number
}): Promise<{ items: ManagedArticleItem[]; totalCount: number; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { items: [], totalCount: 0 }
  }

  let scopedUserId = params.authorId
  if (!scopedUserId) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return { items: [], totalCount: 0 }
    }
    scopedUserId = user.id
  }

  const page = params.page ?? 1
  const pageSize = params.pageSize ?? 12
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('articles')
    .select(
      'id, title, slug, excerpt, status, visibility, cover_image_url, publication_id, category_id, author_id, review_note, published_at, scheduled_at, submitted_at, updated_at, created_at, publication:publications(name, slug), author:profiles!articles_author_id_fkey(display_name, username), article_tags(tag:tags(name))',
      { count: 'exact' },
    )

  if (params.includeEditablePublications && !params.authorId) {
    const { data: pubRoles } = await supabase
      .from('publication_members')
      .select('publication_id')
      .eq('user_id', scopedUserId)
      .in('role', ['owner', 'admin', 'editor'])

    const editablePubIds = (pubRoles ?? []).map((r) => r.publication_id)
    if (editablePubIds.length > 0) {
      query = query.or(`author_id.eq.${scopedUserId},publication_id.in.(${editablePubIds.join(',')})`)
    } else {
      query = query.eq('author_id', scopedUserId)
    }
  } else {
    query = query.eq('author_id', scopedUserId)
  }

  if (params.status && params.status !== 'all') {
    query = query.eq('status', params.status)
  }

  const q = params.search?.trim()
  if (q) {
    query = query.ilike('title', `%${q}%`)
  }

  if (params.sort === 'updated_asc') {
    query = query.order('updated_at', { ascending: true })
  } else if (params.sort === 'published_desc') {
    query = query.order('published_at', { ascending: false, nullsFirst: false })
  } else {
    query = query.order('updated_at', { ascending: false })
  }

  const { data, count, error } = await query.range(from, to)

  if (error) {
    return { items: [], totalCount: 0, error: 'Unable to load articles.' }
  }

  const items: ManagedArticleItem[] = (data ?? []).map((row) => {
    const pub = Array.isArray(row.publication) ? row.publication[0] : row.publication
    const author = Array.isArray(row.author) ? row.author[0] : row.author
    const tags: string[] = []
    for (const link of row.article_tags ?? []) {
      const t = Array.isArray(link.tag) ? link.tag[0] : link.tag
      if (t?.name) tags.push(t.name)
    }

    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      excerpt: row.excerpt,
      status: row.status as ArticleStatus,
      visibility: row.visibility as ArticleVisibility,
      cover_image_url: row.cover_image_url,
      publication_id: row.publication_id,
      publication_name: pub?.name ?? null,
      publication_slug: pub?.slug ?? null,
      category_id: row.category_id,
      author_id: row.author_id,
      author_name: author?.display_name ?? null,
      author_username: author?.username ?? null,
      review_note: row.review_note,
      published_at: row.published_at,
      scheduled_at: row.scheduled_at,
      submitted_at: row.submitted_at,
      updated_at: row.updated_at,
      created_at: row.created_at,
      tags,
    }
  })

  return { items, totalCount: count ?? items.length }
}
