import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { ArticleStatus, ArticleVisibility } from '@/types/database.types'
import type { ViewsDataPoint } from '@/types'

export interface DashboardArticleRow {
  id: string
  title: string
  slug: string
  status: ArticleStatus
  visibility: ArticleVisibility
  cover_image_url: string | null
  publication_name: string | null
  publication_slug: string | null
  author_username: string | null
  tags: string[]
  published_at: string | null
  updated_at: string
  likeCount: number
  clapCount: number
  commentCount: number
  bookmarkCount: number
}

export interface UserDashboardMetrics {
  totalArticles: number
  publishedArticles: number
  draftArticles: number
  pendingReviewArticles: number
  scheduledArticles: number
  archivedArticles: number
  followersCount: number
  totalReactions: number
  totalComments: number
  totalBookmarks: number
  activitySeries: ViewsDataPoint[]
  recentArticles: DashboardArticleRow[]
  topArticles: DashboardArticleRow[]
}

function emptySevenDayBuckets(): { keys: string[]; labels: string[]; counts: Map<string, number> } {
  const keys: string[] = []
  const labels: string[] = []
  const counts = new Map<string, number>()
  const now = new Date()

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    const label = d.toLocaleDateString('en-US', { weekday: 'short' })
    keys.push(key)
    labels.push(label)
    counts.set(key, 0)
  }

  return { keys, labels, counts }
}

export async function getUserDashboardMetrics(userId: string): Promise<{
  metrics: UserDashboardMetrics | null
  error?: string
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { metrics: null, error: 'Supabase is not configured.' }
  }

  const [articlesRes, followersRes] = await Promise.all([
    supabase
      .from('articles')
      .select(
        'id, title, slug, status, visibility, cover_image_url, published_at, updated_at, publication:publications(name, slug), author:profiles!articles_author_id_fkey(username), article_tags(tag:tags(name))',
      )
      .eq('author_id', userId)
      .order('updated_at', { ascending: false })
      .limit(100),
    supabase
      .from('user_follows')
      .select('id', { count: 'exact', head: true })
      .eq('following_id', userId),
  ])

  if (articlesRes.error) {
    return { metrics: null, error: 'Unable to load dashboard metrics.' }
  }

  const rows = articlesRes.data ?? []
  let publishedArticles = 0
  let draftArticles = 0
  let pendingReviewArticles = 0
  let scheduledArticles = 0
  let archivedArticles = 0

  const mapped: DashboardArticleRow[] = rows.map((row) => {
    const status = row.status as ArticleStatus
    if (status === 'published') publishedArticles += 1
    else if (status === 'draft') draftArticles += 1
    else if (status === 'pending_review') pendingReviewArticles += 1
    else if (status === 'scheduled') scheduledArticles += 1
    else if (status === 'archived') archivedArticles += 1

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
      status,
      visibility: row.visibility as ArticleVisibility,
      cover_image_url: row.cover_image_url,
      publication_name: pub?.name ?? null,
      publication_slug: pub?.slug ?? null,
      author_username: author?.username ?? null,
      tags,
      published_at: row.published_at,
      updated_at: row.updated_at,
      likeCount: 0,
      clapCount: 0,
      commentCount: 0,
      bookmarkCount: 0,
    }
  })

  const publishedRows = mapped.filter((a) => a.status === 'published').slice(0, 50)
  const publishedIds = publishedRows.map((a) => a.id)

  const buckets = emptySevenDayBuckets()
  const sinceIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  let totalReactions = 0
  let totalComments = 0
  let totalBookmarks = 0

  if (publishedIds.length > 0) {
    const [summaries, recentReactionsRes, recentCommentsRes] = await Promise.all([
      Promise.all(
        publishedIds.map((articleId) =>
          supabase!
            .rpc('get_article_engagement_summary', { p_article_id: articleId })
            .then(({ data }) => ({ articleId, data })),
        ),
      ),
      supabase
        .from('article_reactions')
        .select('created_at')
        .in('article_id', publishedIds)
        .gte('created_at', sinceIso),
      supabase
        .from('comments')
        .select('created_at')
        .in('article_id', publishedIds)
        .eq('status', 'published')
        .gte('created_at', sinceIso),
    ])

    const summaryById = new Map<
      string,
      { likeCount: number; clapCount: number; commentCount: number; bookmarkCount: number }
    >()

    for (const item of summaries) {
      if (item.data && typeof item.data === 'object' && !Array.isArray(item.data)) {
        const d = item.data as Record<string, unknown>
        const likeCount = Number(d.like_count ?? 0)
        const clapCount = Number(d.clap_count ?? 0)
        const commentCount = Number(d.comment_count ?? 0)
        const bookmarkCount = Number(d.bookmark_count ?? 0)
        summaryById.set(item.articleId, { likeCount, clapCount, commentCount, bookmarkCount })
        totalReactions += likeCount + clapCount
        totalComments += commentCount
        totalBookmarks += bookmarkCount
      }
    }

    for (const article of mapped) {
      const s = summaryById.get(article.id)
      if (s) {
        article.likeCount = s.likeCount
        article.clapCount = s.clapCount
        article.commentCount = s.commentCount
        article.bookmarkCount = s.bookmarkCount
      }
    }

    for (const row of [...(recentReactionsRes.data ?? []), ...(recentCommentsRes.data ?? [])]) {
      const key = row.created_at.slice(0, 10)
      if (buckets.counts.has(key)) {
        buckets.counts.set(key, (buckets.counts.get(key) ?? 0) + 1)
      }
    }
  }

  const activitySeries: ViewsDataPoint[] = buckets.keys.map((key, index) => ({
    label: buckets.labels[index] ?? key,
    views: buckets.counts.get(key) ?? 0,
  }))

  const topArticles = [...mapped]
    .filter((a) => a.status === 'published')
    .sort((a, b) => {
      const scoreA = a.likeCount + a.clapCount + a.commentCount + a.bookmarkCount
      const scoreB = b.likeCount + b.clapCount + b.commentCount + b.bookmarkCount
      if (scoreB !== scoreA) return scoreB - scoreA
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    })

  return {
    metrics: {
      totalArticles: mapped.length,
      publishedArticles,
      draftArticles,
      pendingReviewArticles,
      scheduledArticles,
      archivedArticles,
      followersCount: followersRes.count ?? 0,
      totalReactions,
      totalComments,
      totalBookmarks,
      activitySeries,
      recentArticles: mapped.slice(0, 5),
      topArticles,
    },
  }
}
