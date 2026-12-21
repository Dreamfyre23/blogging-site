import type { JSONContent } from '@tiptap/core'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { Json } from '@/types/database.types'
import {
  EMPTY_TIPTAP_DOC,
  normalizeTagList,
  slugifyArticleTitle,
  slugifyTag,
} from '@/features/editor/utils/slug'
import type { ArticleDraftState } from '@/features/editor/types'

export interface SaveDraftPayload {
  title: string
  slug: string
  excerpt: string
  content: JSONContent
  coverImageUrl: string | null
  publicationId: string | null
  categoryId: string | null
  visibility: 'public' | 'unlisted'
  tags: string[]
  seoTitle: string
  seoDescription: string
  canonicalUrl: string
}

export interface MyArticleSummary {
  id: string
  title: string
  slug: string
  status: 'draft' | 'published' | 'scheduled' | 'archived'
  cover_image_url: string | null
  publication_id: string | null
  updated_at: string
  published_at: string | null
  author_id: string
  publication_name: string | null
  tags: string[]
}

function mapArticleError(message: string, code?: string): string {
  const lower = message.toLowerCase()
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission')) {
    return 'You do not have permission to edit or save this article.'
  }
  if (code === '23505' || lower.includes('unique')) {
    return 'An article with this slug already exists in the selected destination.'
  }
  if (lower.includes('url_format')) {
    return 'Image and canonical URLs must start with http:// or https://.'
  }
  return 'Unable to save article draft right now. Please try again.'
}

function sanitizeJsonContent(content: JSONContent): NonNullable<Json> {
  return content as unknown as NonNullable<Json>
}

function parseJsonContent(value: Json | null | undefined): JSONContent {
  if (value && typeof value === 'object' && !Array.isArray(value) && 'type' in value) {
    return value as unknown as JSONContent
  }
  return EMPTY_TIPTAP_DOC
}

async function syncArticleTags(articleId: string, rawTags: string[]): Promise<string | null> {
  if (!supabase) return null
  const normalizedNames = normalizeTagList(rawTags)

  const targetTagIds: string[] = []
  for (const name of normalizedNames) {
    const slug = slugifyTag(name)
    if (!slug) continue

    const { data: existing } = await supabase
      .from('tags')
      .select('id')
      .eq('slug', slug)
      .maybeSingle()

    if (existing?.id) {
      targetTagIds.push(existing.id)
      continue
    }

    const { data: created, error: insertError } = await supabase
      .from('tags')
      .insert({ name, slug })
      .select('id')
      .single()

    if (insertError) {
      // Handle race condition where another author just created the same tag slug
      const { data: retry } = await supabase
        .from('tags')
        .select('id')
        .eq('slug', slug)
        .maybeSingle()
      if (retry?.id) {
        targetTagIds.push(retry.id)
      }
      continue
    }
    if (created?.id) {
      targetTagIds.push(created.id)
    }
  }

  const { data: currentRows } = await supabase
    .from('article_tags')
    .select('tag_id')
    .eq('article_id', articleId)

  const currentIds = new Set((currentRows ?? []).map((row) => row.tag_id))
  const desiredIds = new Set(targetTagIds)

  const toAdd = targetTagIds.filter((id) => !currentIds.has(id))
  const toRemove = Array.from(currentIds).filter((id) => !desiredIds.has(id))

  if (toAdd.length > 0) {
    const { error } = await supabase
      .from('article_tags')
      .insert(toAdd.map((tag_id) => ({ article_id: articleId, tag_id })))
    if (error) return 'Article saved, but some tags could not be attached.'
  }

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from('article_tags')
      .delete()
      .eq('article_id', articleId)
      .in('tag_id', toRemove)
    if (error) return 'Article saved, but some removed tags could not be updated.'
  }

  return null
}

export async function getArticleForEdit(
  articleId: string,
): Promise<{ draft: ArticleDraftState | null; notFound?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { draft: null, error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('articles')
    .select(
      'id, author_id, publication_id, category_id, title, slug, excerpt, content, cover_image_url, seo_title, seo_description, canonical_url, status, visibility, scheduled_at, published_at, review_note, updated_at',
    )
    .eq('id', articleId)
    .maybeSingle()

  if (error) {
    return { draft: null, error: mapArticleError(error.message, error.code) }
  }

  if (!data) {
    return { draft: null, notFound: true }
  }

  const { data: tagLinks } = await supabase
    .from('article_tags')
    .select('tag:tags(name)')
    .eq('article_id', data.id)

  const tags: string[] = []
  for (const row of tagLinks ?? []) {
    const tagObj = Array.isArray(row.tag) ? row.tag[0] : row.tag
    if (tagObj?.name) tags.push(tagObj.name)
  }

  return {
    draft: {
      id: data.id,
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt ?? '',
      content: parseJsonContent(data.content),
      coverImageUrl: data.cover_image_url,
      publicationId: data.publication_id,
      categoryId: data.category_id,
      tags,
      seoTitle: data.seo_title ?? '',
      seoDescription: data.seo_description ?? '',
      canonicalUrl: data.canonical_url ?? '',
      status: data.status as ArticleDraftState['status'],
      visibility: data.visibility as ArticleDraftState['visibility'],
      scheduledAt: data.scheduled_at,
      publishedAt: data.published_at,
      reviewNote: data.review_note,
      authorId: data.author_id,
      updatedAt: data.updated_at,
    },
  }
}

export async function createArticleDraft(
  payload: SaveDraftPayload,
): Promise<{ id?: string; slug?: string; updatedAt?: string; warning?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  // Derive authenticated author_id directly from Supabase Auth (never from frontend props)
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: 'You must be signed in to create an article.' }
  }

  const safeTitle = payload.title.trim() || 'Untitled draft'
  const baseSlug = payload.slug.trim().toLowerCase() || slugifyArticleTitle(safeTitle)

  const attemptInsert = async (slugToUse: string) =>
    supabase!
      .from('articles')
      .insert({
        author_id: user.id,
        publication_id: payload.publicationId,
        category_id: payload.publicationId ? payload.categoryId : null,
        title: safeTitle.slice(0, 200),
        slug: slugToUse,
        excerpt: payload.excerpt.trim() || null,
        content: sanitizeJsonContent(payload.content),
        cover_image_url: payload.coverImageUrl || null,
        seo_title: payload.seoTitle.trim() || null,
        seo_description: payload.seoDescription.trim() || null,
        canonical_url: payload.canonicalUrl.trim() || null,
        status: 'draft',
        visibility: payload.visibility,
      })
      .select('id, slug, updated_at')
      .single()

  let { data, error } = await attemptInsert(baseSlug)

  if (error?.code === '23505') {
    const suffix = Date.now().toString(36).slice(-5)
    const retrySlug = `${baseSlug.slice(0, 190)}-${suffix}`
    const retryResult = await attemptInsert(retrySlug)
    data = retryResult.data
    error = retryResult.error
  }

  if (error || !data) {
    return { error: mapArticleError(error?.message ?? 'Insert failed', error?.code) }
  }

  const tagWarning = await syncArticleTags(data.id, payload.tags)
  return {
    id: data.id,
    slug: data.slug,
    updatedAt: data.updated_at,
    warning: tagWarning ?? undefined,
  }
}

export async function updateArticleDraft(
  articleId: string,
  payload: SaveDraftPayload,
): Promise<{ updatedAt?: string; warning?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const safeTitle = payload.title.trim() || 'Untitled draft'
  const safeSlug = payload.slug.trim().toLowerCase() || slugifyArticleTitle(safeTitle)

  // Note: Never alters `status` to `published` during draft editing phase.
  const { data, error } = await supabase
    .from('articles')
    .update({
      publication_id: payload.publicationId,
      category_id: payload.publicationId ? payload.categoryId : null,
      title: safeTitle.slice(0, 200),
      slug: safeSlug,
      excerpt: payload.excerpt.trim() || null,
      content: sanitizeJsonContent(payload.content),
      cover_image_url: payload.coverImageUrl || null,
      seo_title: payload.seoTitle.trim() || null,
      seo_description: payload.seoDescription.trim() || null,
      canonical_url: payload.canonicalUrl.trim() || null,
      visibility: payload.visibility,
    })
    .eq('id', articleId)
    .select('updated_at')
    .single()

  if (error || !data) {
    return { error: mapArticleError(error?.message ?? 'Update failed', error?.code) }
  }

  const tagWarning = await syncArticleTags(articleId, payload.tags)
  return {
    updatedAt: data.updated_at,
    warning: tagWarning ?? undefined,
  }
}

export async function listMyArticles(
  userId: string,
): Promise<{ articles: MyArticleSummary[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { articles: [] }
  }

  const { data, error } = await supabase
    .from('articles')
    .select(
      'id, title, slug, status, cover_image_url, publication_id, updated_at, published_at, author_id, publication:publications(name), article_tags(tag:tags(name))',
    )
    .eq('author_id', userId)
    .order('updated_at', { ascending: false })

  if (error) {
    return { articles: [], error: 'Unable to load your articles.' }
  }

  const articles: MyArticleSummary[] = (data ?? []).map((row) => {
    const pub = Array.isArray(row.publication) ? row.publication[0] : row.publication
    const tags: string[] = []
    for (const link of row.article_tags ?? []) {
      const t = Array.isArray(link.tag) ? link.tag[0] : link.tag
      if (t?.name) tags.push(t.name)
    }
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      status: row.status as MyArticleSummary['status'],
      cover_image_url: row.cover_image_url,
      publication_id: row.publication_id,
      updated_at: row.updated_at,
      published_at: row.published_at,
      author_id: row.author_id,
      publication_name: pub?.name ?? null,
      tags,
    }
  })

  return { articles }
}

export async function deleteArticleDraft(articleId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const { error } = await supabase.from('articles').delete().eq('id', articleId)
  if (error) {
    return { error: mapArticleError(error.message, error.code) }
  }
  return {}
}
