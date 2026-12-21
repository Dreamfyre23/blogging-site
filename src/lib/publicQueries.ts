import { createServerSupabaseClient } from '@/lib/supabase/server'
import { calculateReadingTimeFromJson } from '@/lib/renderTiptapJson'
import {
  articleCanonicalPath,
  type FullPublicArticle,
  type PublicArticleCardData,
} from '@/lib/publicArticleTypes'
import type { Json } from '@/types/database.types'

export { articleCanonicalPath, type FullPublicArticle, type PublicArticleCardData }

function mapCardRow(row: {
  id: string
  slug: string
  title: string
  excerpt: string | null
  content: Json
  cover_image_url: string | null
  published_at: string | null
  updated_at: string
  author: unknown
  publication: unknown
  category: unknown
  article_tags: unknown
}): PublicArticleCardData | null {
  const authorRaw = Array.isArray(row.author) ? row.author[0] : row.author
  const author = authorRaw as PublicArticleCardData['author'] | undefined
  if (!author?.username) return null

  const pubRaw = Array.isArray(row.publication) ? row.publication[0] : row.publication
  const publication = (pubRaw as PublicArticleCardData['publication']) ?? null

  const catRaw = Array.isArray(row.category) ? row.category[0] : row.category
  const category = (catRaw as PublicArticleCardData['category']) ?? null

  const tags: { name: string; slug: string }[] = []
  if (Array.isArray(row.article_tags)) {
    for (const link of row.article_tags) {
      const tRaw = (link as { tag?: unknown }).tag
      const t = (Array.isArray(tRaw) ? tRaw[0] : tRaw) as { name?: string; slug?: string } | undefined
      if (t?.name && t?.slug) tags.push({ name: t.name, slug: t.slug })
    }
  }

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    cover_image_url: row.cover_image_url,
    published_at: row.published_at,
    updated_at: row.updated_at,
    readingTimeMinutes: calculateReadingTimeFromJson(row.content),
    author,
    publication,
    category,
    tags,
  }
}

const CARD_SELECT =
  'id, slug, title, excerpt, content, cover_image_url, published_at, updated_at, author:profiles!articles_author_id_fkey(id, username, display_name, avatar_url), publication:publications(id, name, slug, logo_url), category:categories(id, name, slug), article_tags(tag:tags(name, slug))'

export async function getHomepageData() {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return {
      featured: [] as PublicArticleCardData[],
      latest: [] as PublicArticleCardData[],
      trending: [] as PublicArticleCardData[],
      publications: [] as { id: string; name: string; slug: string; description: string | null; logo_url: string | null; cover_image_url: string | null }[],
      authors: [] as { id: string; username: string; display_name: string; bio: string | null; avatar_url: string | null }[],
      tags: [] as { id: string; name: string; slug: string }[],
    }
  }

  const [articlesRes, pubsRes, authorsRes, tagsRes] = await Promise.all([
    supabase
      .from('articles')
      .select(CARD_SELECT)
      .eq('status', 'published')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false })
      .limit(12),
    supabase
      .from('publications')
      .select('id, name, slug, description, logo_url, cover_image_url')
      .order('created_at', { ascending: false })
      .limit(6),
    supabase
      .from('profiles')
      .select('id, username, display_name, bio, avatar_url')
      .order('created_at', { ascending: false })
      .limit(6),
    supabase
      .from('tags')
      .select('id, name, slug')
      .order('name', { ascending: true })
      .limit(12),
  ])

  const allCards = (articlesRes.data ?? [])
    .map(mapCardRow)
    .filter((item): item is PublicArticleCardData => item !== null)

  // Featured = latest 2 with cover images (or latest 2)
  const withCovers = allCards.filter((a) => Boolean(a.cover_image_url))
  const featured = (withCovers.length >= 2 ? withCovers : allCards).slice(0, 2)
  const latest = allCards
  // Trending fallback: recently updated/published articles (no engagement telemetry table yet)
  const trending = [...allCards]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5)

  return {
    featured,
    latest,
    trending,
    publications: pubsRes.data ?? [],
    authors: authorsRes.data ?? [],
    tags: tagsRes.data ?? [],
  }
}

export async function resolveDirectArticle(
  scope: 'author' | 'publication',
  namespace: string,
  slug: string,
): Promise<{
  article?: FullPublicArticle
  redirectPath?: string
}> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return {}

  const normalizedNamespace = namespace.toLowerCase().trim()
  const normalizedSlug = slug.toLowerCase().trim()

  const FULL_SELECT =
    'id, slug, title, excerpt, content, cover_image_url, seo_title, seo_description, canonical_url, visibility, published_at, updated_at, author:profiles!articles_author_id_fkey(id, username, display_name, bio, avatar_url, website_url), publication:publications(id, name, slug, description, logo_url, website_url), category:categories(id, name, slug), article_tags(tag:tags(name, slug))'

  if (scope === 'author') {
    const { data: author } = await supabase
      .from('profiles')
      .select('id, username')
      .eq('username', normalizedNamespace)
      .maybeSingle()

    if (author) {
      const { data: article } = await supabase
        .from('articles')
        .select(FULL_SELECT)
        .eq('author_id', author.id)
        .eq('slug', normalizedSlug)
        .eq('status', 'published')
        .eq('visibility', 'public')
        .maybeSingle()

      if (article) {
        return { article: mapFullRow(article) }
      }

      // Check persistent slug redirects
      const { data: redirect } = await supabase
        .from('article_slug_redirects')
        .select('article:articles(slug, publication:publications(slug), author:profiles!articles_author_id_fkey(username))')
        .eq('author_id', author.id)
        .is('publication_id', null)
        .eq('old_slug', normalizedSlug)
        .maybeSingle()

      if (redirect?.article) {
        const target = Array.isArray(redirect.article) ? redirect.article[0] : redirect.article
        if (target?.slug) {
          const targetPub = Array.isArray(target.publication) ? target.publication[0] : target.publication
          const targetAuthor = Array.isArray(target.author) ? target.author[0] : target.author
          if (targetPub?.slug) {
            return { redirectPath: `/p/${targetPub.slug}/${target.slug}` }
          }
          if (targetAuthor?.username && target.slug !== normalizedSlug) {
            return { redirectPath: `/@${targetAuthor.username}/${target.slug}` }
          }
        }
      }
    }
  } else {
    const { data: pub } = await supabase
      .from('publications')
      .select('id, slug')
      .eq('slug', normalizedNamespace)
      .maybeSingle()

    if (pub) {
      const { data: article } = await supabase
        .from('articles')
        .select(FULL_SELECT)
        .eq('publication_id', pub.id)
        .eq('slug', normalizedSlug)
        .eq('status', 'published')
        .eq('visibility', 'public')
        .maybeSingle()

      if (article) {
        return { article: mapFullRow(article) }
      }

      const { data: redirect } = await supabase
        .from('article_slug_redirects')
        .select('article:articles(slug, publication:publications(slug), author:profiles!articles_author_id_fkey(username))')
        .eq('publication_id', pub.id)
        .eq('old_slug', normalizedSlug)
        .maybeSingle()

      if (redirect?.article) {
        const target = Array.isArray(redirect.article) ? redirect.article[0] : redirect.article
        if (target?.slug && target.slug !== normalizedSlug) {
          const targetPub = Array.isArray(target.publication) ? target.publication[0] : target.publication
          const targetAuthor = Array.isArray(target.author) ? target.author[0] : target.author
          if (targetPub?.slug) {
            return { redirectPath: `/p/${targetPub.slug}/${target.slug}` }
          }
          if (targetAuthor?.username) {
            return { redirectPath: `/@${targetAuthor.username}/${target.slug}` }
          }
        }
      }
    }
  }

  // Exact-match fallback for unlisted published articles (never listed in feeds/search/sitemap)
  const { data: unlisted } = await supabase.rpc('get_unlisted_article_by_slug', {
    p_scope: scope,
    p_namespace: normalizedNamespace,
    p_slug: normalizedSlug,
  })

  if (unlisted && typeof unlisted === 'object' && !Array.isArray(unlisted)) {
    const u = unlisted as unknown as Record<string, unknown>
    const author = u.author as FullPublicArticle['author'] & { bio: string | null; website_url: string | null }
    const pub = (u.publication as (NonNullable<FullPublicArticle['publication']> & { description: string | null; website_url: string | null }) | null) ?? null
    const cat = (u.category as FullPublicArticle['category']) ?? null
    const tags = Array.isArray(u.tags) ? (u.tags as { name: string; slug: string }[]) : []
    const content = (u.content as Json) ?? {}
    return {
      article: {
        id: String(u.id),
        slug: String(u.slug),
        title: String(u.title),
        excerpt: typeof u.excerpt === 'string' ? u.excerpt : null,
        content,
        cover_image_url: typeof u.cover_image_url === 'string' ? u.cover_image_url : null,
        seo_title: typeof u.seo_title === 'string' ? u.seo_title : null,
        seo_description: typeof u.seo_description === 'string' ? u.seo_description : null,
        canonical_url: typeof u.canonical_url === 'string' ? u.canonical_url : null,
        visibility: 'unlisted',
        published_at: typeof u.published_at === 'string' ? u.published_at : null,
        updated_at: typeof u.updated_at === 'string' ? u.updated_at : '',
        readingTimeMinutes: calculateReadingTimeFromJson(content),
        author: {
          id: author.id,
          username: author.username,
          display_name: author.display_name,
          avatar_url: author.avatar_url,
        },
        authorBio: author.bio,
        authorWebsite: author.website_url,
        publication: pub
          ? { id: pub.id, name: pub.name, slug: pub.slug, logo_url: pub.logo_url }
          : null,
        publicationDescription: pub?.description ?? null,
        publicationWebsite: pub?.website_url ?? null,
        category: cat,
        tags,
      },
    }
  }

  return {}
}

function mapFullRow(row: Record<string, unknown>): FullPublicArticle {
  const authorRaw = Array.isArray(row.author) ? row.author[0] : row.author
  const author = authorRaw as FullPublicArticle['author'] & {
    bio: string | null
    website_url: string | null
  }
  const pubRaw = Array.isArray(row.publication) ? row.publication[0] : row.publication
  const pub = (pubRaw as (NonNullable<FullPublicArticle['publication']> & {
    description: string | null
    website_url: string | null
  }) | null) ?? null
  const catRaw = Array.isArray(row.category) ? row.category[0] : row.category
  const cat = (catRaw as FullPublicArticle['category']) ?? null
  const tags: { name: string; slug: string }[] = []
  if (Array.isArray(row.article_tags)) {
    for (const link of row.article_tags) {
      const tRaw = (link as { tag?: unknown }).tag
      const t = (Array.isArray(tRaw) ? tRaw[0] : tRaw) as { name?: string; slug?: string } | undefined
      if (t?.name && t?.slug) tags.push({ name: t.name, slug: t.slug })
    }
  }
  const content = (row.content as Json) ?? {}
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    excerpt: typeof row.excerpt === 'string' ? row.excerpt : null,
    content,
    cover_image_url: typeof row.cover_image_url === 'string' ? row.cover_image_url : null,
    seo_title: typeof row.seo_title === 'string' ? row.seo_title : null,
    seo_description: typeof row.seo_description === 'string' ? row.seo_description : null,
    canonical_url: typeof row.canonical_url === 'string' ? row.canonical_url : null,
    visibility: (row.visibility === 'unlisted' ? 'unlisted' : 'public'),
    published_at: typeof row.published_at === 'string' ? row.published_at : null,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : '',
    readingTimeMinutes: calculateReadingTimeFromJson(content),
    author: {
      id: author.id,
      username: author.username,
      display_name: author.display_name,
      avatar_url: author.avatar_url,
    },
    authorBio: author.bio,
    authorWebsite: author.website_url,
    publication: pub
      ? { id: pub.id, name: pub.name, slug: pub.slug, logo_url: pub.logo_url }
      : null,
    publicationDescription: pub?.description ?? null,
    publicationWebsite: pub?.website_url ?? null,
    category: cat,
    tags,
  }
}

export async function getRelatedPublicArticles(
  articleId: string,
  publicationId: string | null,
  limit = 3,
): Promise<PublicArticleCardData[]> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return []

  let query = supabase
    .from('articles')
    .select(CARD_SELECT)
    .eq('status', 'published')
    .eq('visibility', 'public')
    .neq('id', articleId)
    .order('published_at', { ascending: false })
    .limit(limit)

  if (publicationId) {
    query = query.eq('publication_id', publicationId)
  }

  const { data } = await query
  return (data ?? [])
    .map(mapCardRow)
    .filter((item): item is PublicArticleCardData => item !== null)
}

export async function searchPublicArticles(params: {
  q?: string
  author?: string
  publication?: string
  category?: string
  tag?: string
  page?: number
  pageSize?: number
}): Promise<{
  items: PublicArticleCardData[]
  totalCount: number
  facets: {
    authors: { username: string; display_name: string }[]
    publications: { slug: string; name: string }[]
    tags: { slug: string; name: string }[]
  }
}> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return { items: [], totalCount: 0, facets: { authors: [], publications: [], tags: [] } }
  }

  const page = Math.max(1, params.page ?? 1)
  const pageSize = params.pageSize ?? 12
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const [authorsRes, pubsRes, tagsRes] = await Promise.all([
    supabase.from('profiles').select('id, username, display_name').order('display_name').limit(50),
    supabase.from('publications').select('id, slug, name').order('name').limit(50),
    supabase.from('tags').select('id, slug, name').order('name').limit(50),
  ])

  let query = supabase
    .from('articles')
    .select(CARD_SELECT, { count: 'exact' })
    .eq('status', 'published')
    .eq('visibility', 'public')

  if (params.q?.trim()) {
    query = query.textSearch('search_vector', params.q.trim(), {
      type: 'websearch',
      config: 'english',
    })
  }

  if (params.author?.trim()) {
    const matchAuthor = (authorsRes.data ?? []).find(
      (a) => a.username.toLowerCase() === params.author!.trim().toLowerCase(),
    )
    if (!matchAuthor) {
      return {
        items: [],
        totalCount: 0,
        facets: {
          authors: (authorsRes.data ?? []).map(({ username, display_name }) => ({ username, display_name })),
          publications: (pubsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
          tags: (tagsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
        },
      }
    }
    query = query.eq('author_id', matchAuthor.id)
  }

  if (params.publication?.trim()) {
    const matchPub = (pubsRes.data ?? []).find(
      (p) => p.slug.toLowerCase() === params.publication!.trim().toLowerCase(),
    )
    if (!matchPub) {
      return {
        items: [],
        totalCount: 0,
        facets: {
          authors: (authorsRes.data ?? []).map(({ username, display_name }) => ({ username, display_name })),
          publications: (pubsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
          tags: (tagsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
        },
      }
    }
    query = query.eq('publication_id', matchPub.id)
  }

  if (params.category?.trim()) {
    const { data: cat } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', params.category.trim().toLowerCase())
      .maybeSingle()
    if (!cat) {
      return {
        items: [],
        totalCount: 0,
        facets: {
          authors: (authorsRes.data ?? []).map(({ username, display_name }) => ({ username, display_name })),
          publications: (pubsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
          tags: (tagsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
        },
      }
    }
    query = query.eq('category_id', cat.id)
  }

  if (params.tag?.trim()) {
    const matchTag = (tagsRes.data ?? []).find(
      (t) => t.slug.toLowerCase() === params.tag!.trim().toLowerCase(),
    )
    if (!matchTag) {
      return {
        items: [],
        totalCount: 0,
        facets: {
          authors: (authorsRes.data ?? []).map(({ username, display_name }) => ({ username, display_name })),
          publications: (pubsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
          tags: (tagsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
        },
      }
    }
    const { data: links } = await supabase
      .from('article_tags')
      .select('article_id')
      .eq('tag_id', matchTag.id)
    const ids = (links ?? []).map((l) => l.article_id)
    if (ids.length === 0) {
      return {
        items: [],
        totalCount: 0,
        facets: {
          authors: (authorsRes.data ?? []).map(({ username, display_name }) => ({ username, display_name })),
          publications: (pubsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
          tags: (tagsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
        },
      }
    }
    query = query.in('id', ids)
  }

  const { data, count } = await query
    .order('published_at', { ascending: false })
    .range(from, to)

  return {
    items: (data ?? [])
      .map(mapCardRow)
      .filter((item): item is PublicArticleCardData => item !== null),
    totalCount: count ?? 0,
    facets: {
      authors: (authorsRes.data ?? []).map(({ username, display_name }) => ({ username, display_name })),
      publications: (pubsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
      tags: (tagsRes.data ?? []).map(({ slug, name }) => ({ slug, name })),
    },
  }
}
