import { calculateReadingTimeFromJson } from '@/lib/renderTiptapJson'
import type { PublicArticleCardData } from '@/lib/publicArticleTypes'
import { supabase } from '@/lib/supabase'
import type {
  CommentStatus,
  Json,
  NotificationType,
  ReactionType,
} from '@/types/database.types'
import type {
  ArticleEngagementSummary,
  BookmarkedArticleItem,
  EngagementComment,
  FollowProfileItem,
  FollowedPublicationItem,
  NotificationItem,
  NotificationPreferences,
  ReadingHistoryItem,
} from '@/features/engagement/types'

export class EngagementAuthError extends Error {
  constructor(message = 'Please sign in to perform this action.') {
    super(message)
    this.name = 'EngagementAuthError'
  }
}

const ARTICLE_CARD_SELECT =
  'id, slug, title, excerpt, content, cover_image_url, published_at, updated_at, author:profiles!articles_author_id_fkey(id, username, display_name, avatar_url), publication:publications(id, name, slug, logo_url), category:categories(id, name, slug), article_tags(tag:tags(name, slug))'

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.')
  }
  return supabase
}

async function requireUserId(): Promise<string> {
  const client = requireClient()
  const {
    data: { user },
    error,
  } = await client.auth.getUser()
  if (error || !user) {
    throw new EngagementAuthError()
  }
  return user.id
}

function mapRawArticleCard(row: unknown): PublicArticleCardData | null {
  if (!row || typeof row !== 'object') return null
  const r = row as Record<string, unknown>
  const authorRaw = Array.isArray(r.author) ? r.author[0] : r.author
  const author = authorRaw as PublicArticleCardData['author'] | undefined
  if (!author?.username || typeof r.id !== 'string' || typeof r.slug !== 'string' || typeof r.title !== 'string') {
    return null
  }

  const pubRaw = Array.isArray(r.publication) ? r.publication[0] : r.publication
  const catRaw = Array.isArray(r.category) ? r.category[0] : r.category
  const tags: { name: string; slug: string }[] = []
  if (Array.isArray(r.article_tags)) {
    for (const link of r.article_tags) {
      const tRaw = (link as { tag?: unknown }).tag
      const t = (Array.isArray(tRaw) ? tRaw[0] : tRaw) as { name?: string; slug?: string } | undefined
      if (t?.name && t?.slug) tags.push({ name: t.name, slug: t.slug })
    }
  }

  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: typeof r.excerpt === 'string' ? r.excerpt : null,
    cover_image_url: typeof r.cover_image_url === 'string' ? r.cover_image_url : null,
    published_at: typeof r.published_at === 'string' ? r.published_at : null,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : new Date().toISOString(),
    readingTimeMinutes: calculateReadingTimeFromJson((r.content as Json) ?? null),
    author,
    publication: (pubRaw as PublicArticleCardData['publication']) ?? null,
    category: (catRaw as PublicArticleCardData['category']) ?? null,
    tags,
  }
}

export function sanitizeCommentContent(raw: string): string {
  // Strip unsafe control characters (preserving tabs/newlines) and collapse outer whitespace
  const cleaned = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim()
  if (!cleaned) {
    throw new Error('Comment cannot be empty.')
  }
  if (cleaned.length > 4000) {
    throw new Error('Comment must be 4,000 characters or fewer.')
  }
  return cleaned
}

// ============================================================================
// Article Engagement Summary, Bookmarks & Reactions
// ============================================================================

export async function getArticleEngagementSummary(articleId: string): Promise<ArticleEngagementSummary> {
  const fallback: ArticleEngagementSummary = {
    like_count: 0,
    clap_count: 0,
    bookmark_count: 0,
    comment_count: 0,
    viewer_reaction: null,
    viewer_bookmarked: false,
  }
  if (!supabase) return fallback

  const { data, error } = await supabase.rpc('get_article_engagement_summary', {
    p_article_id: articleId,
  })
  if (error || !data || typeof data !== 'object') return fallback
  const d = data as Record<string, unknown>
  return {
    like_count: Number(d.like_count ?? 0),
    clap_count: Number(d.clap_count ?? 0),
    bookmark_count: Number(d.bookmark_count ?? 0),
    comment_count: Number(d.comment_count ?? 0),
    viewer_reaction: d.viewer_reaction === 'like' || d.viewer_reaction === 'clap' ? d.viewer_reaction : null,
    viewer_bookmarked: Boolean(d.viewer_bookmarked),
  }
}

export async function getViewerBookmarkedArticleIds(articleIds: string[]): Promise<Set<string>> {
  if (!supabase || articleIds.length === 0) return new Set()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return new Set()

  const { data, error } = await supabase
    .from('article_bookmarks')
    .select('article_id')
    .eq('user_id', user.id)
    .in('article_id', articleIds)

  if (error || !data) return new Set()
  return new Set(data.map((row) => row.article_id))
}

export async function toggleBookmark(articleId: string, nextBookmarked: boolean): Promise<boolean> {
  const client = requireClient()
  const userId = await requireUserId()

  if (nextBookmarked) {
    const { error } = await client
      .from('article_bookmarks')
      .upsert({ user_id: userId, article_id: articleId }, { onConflict: 'user_id,article_id', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
    return true
  }

  const { error } = await client
    .from('article_bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('article_id', articleId)
  if (error) throw new Error(error.message)
  return false
}

export async function listUserBookmarks(
  page = 1,
  pageSize = 12,
): Promise<{ items: BookmarkedArticleItem[]; total: number }> {
  const client = requireClient()
  const userId = await requireUserId()
  const from = (Math.max(1, page) - 1) * pageSize
  const to = from + pageSize - 1

  const { data, count, error } = await client
    .from('article_bookmarks')
    .select(`id, article_id, created_at, article:articles!inner(${ARTICLE_CARD_SELECT})`, {
      count: 'exact',
    })
    .eq('user_id', userId)
    .eq('article.status', 'published')
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) throw new Error(error.message)

  const items: BookmarkedArticleItem[] = []
  for (const row of data ?? []) {
    const card = mapRawArticleCard(row.article)
    if (card) {
      items.push({
        id: row.id,
        article_id: row.article_id,
        created_at: row.created_at,
        article: card,
      })
    }
  }

  return { items, total: count ?? items.length }
}

export async function setArticleReaction(
  articleId: string,
  reactionType: ReactionType | null,
): Promise<ArticleEngagementSummary> {
  const client = requireClient()
  const userId = await requireUserId()

  if (reactionType === null) {
    const { error } = await client
      .from('article_reactions')
      .delete()
      .eq('user_id', userId)
      .eq('article_id', articleId)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await client
      .from('article_reactions')
      .upsert(
        { user_id: userId, article_id: articleId, reaction_type: reactionType },
        { onConflict: 'user_id,article_id' },
      )
    if (error) throw new Error(error.message)
  }

  return getArticleEngagementSummary(articleId)
}

// ============================================================================
// Comments & Moderation
// ============================================================================

export async function listArticleComments(
  articleId: string,
  options?: { page?: number; pageSize?: number },
): Promise<{ roots: EngagementComment[]; totalRoots: number; totalPublished: number }> {
  const client = requireClient()
  const page = Math.max(1, options?.page ?? 1)
  const pageSize = Math.max(1, Math.min(options?.pageSize ?? 20, 50))
  const from = 0
  const to = page * pageSize - 1

  const {
    data: { user },
  } = await client.auth.getUser()

  const { data: rootRows, count: rootCount, error: rootErr } = await client
    .from('comments')
    .select(
      'id, article_id, parent_id, content, status, edited_at, moderated_at, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)',
      { count: 'exact' },
    )
    .eq('article_id', articleId)
    .is('parent_id', null)
    .order('created_at', { ascending: false })
    .range(from, to)

  if (rootErr) throw new Error(rootErr.message)

  // Fetch replies for this article so multi-level threads stay connected
  const { data: replyRows, error: replyErr } = await client
    .from('comments')
    .select(
      'id, article_id, parent_id, content, status, edited_at, moderated_at, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)',
    )
    .eq('article_id', articleId)
    .not('parent_id', 'is', null)
    .order('created_at', { ascending: true })
    .limit(400)

  if (replyErr) throw new Error(replyErr.message)

  const allRows = [...(rootRows ?? []), ...(replyRows ?? [])]
  const commentIds = allRows.map((c) => c.id)

  const reactionCounts = new Map<string, { like: number; clap: number; viewer: ReactionType | null }>()
  if (commentIds.length > 0) {
    const { data: reactRows } = await client
      .from('comment_reactions')
      .select('comment_id, user_id, reaction_type')
      .in('comment_id', commentIds)

    for (const r of reactRows ?? []) {
      const entry = reactionCounts.get(r.comment_id) ?? { like: 0, clap: 0, viewer: null }
      if (r.reaction_type === 'like') entry.like += 1
      if (r.reaction_type === 'clap') entry.clap += 1
      if (user && r.user_id === user.id && (r.reaction_type === 'like' || r.reaction_type === 'clap')) {
        entry.viewer = r.reaction_type
      }
      reactionCounts.set(r.comment_id, entry)
    }
  }

  const nodeMap = new Map<string, EngagementComment>()
  let totalPublished = 0

  for (const row of allRows) {
    const authorRaw = Array.isArray(row.author) ? row.author[0] : row.author
    const author = (authorRaw as EngagementComment['author'] | undefined) ?? {
      id: '',
      username: 'unknown',
      display_name: 'Reader',
      avatar_url: null,
    }
    const react = reactionCounts.get(row.id) ?? { like: 0, clap: 0, viewer: null }
    const status = row.status as CommentStatus
    if (status === 'published') totalPublished += 1

    nodeMap.set(row.id, {
      id: row.id,
      article_id: row.article_id,
      parent_id: row.parent_id,
      content: status === 'deleted' ? '' : row.content,
      status,
      edited_at: row.edited_at,
      moderated_at: row.moderated_at,
      created_at: row.created_at,
      author,
      like_count: react.like,
      clap_count: react.clap,
      viewer_reaction: react.viewer,
      reply_count: 0,
      replies: [],
    })
  }

  const roots: EngagementComment[] = []
  for (const row of replyRows ?? []) {
    const node = nodeMap.get(row.id)
    if (!node || !node.parent_id) continue
    const parent = nodeMap.get(node.parent_id)
    if (parent) {
      parent.replies.push(node)
    }
  }

  function countDescendants(node: EngagementComment): number {
    let total = 0
    for (const child of node.replies) {
      total += 1 + countDescendants(child)
    }
    node.reply_count = total
    return total
  }

  for (const row of rootRows ?? []) {
    const rootNode = nodeMap.get(row.id)
    if (rootNode) {
      countDescendants(rootNode)
      roots.push(rootNode)
    }
  }

  return {
    roots,
    totalRoots: rootCount ?? roots.length,
    totalPublished,
  }
}

export async function createComment(
  articleId: string,
  rawContent: string,
  parentId?: string | null,
): Promise<EngagementComment> {
  const client = requireClient()
  const userId = await requireUserId()
  const content = sanitizeCommentContent(rawContent)

  const { data, error } = await client
    .from('comments')
    .insert({
      article_id: articleId,
      author_id: userId,
      parent_id: parentId ?? null,
      content,
      status: 'published',
    })
    .select(
      'id, article_id, parent_id, content, status, edited_at, moderated_at, created_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)',
    )
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'Unable to post comment.')
  }

  const authorRaw = Array.isArray(data.author) ? data.author[0] : data.author
  return {
    id: data.id,
    article_id: data.article_id,
    parent_id: data.parent_id,
    content: data.content,
    status: data.status as CommentStatus,
    edited_at: data.edited_at,
    moderated_at: data.moderated_at,
    created_at: data.created_at,
    author: authorRaw as EngagementComment['author'],
    like_count: 0,
    clap_count: 0,
    viewer_reaction: null,
    reply_count: 0,
    replies: [],
  }
}

export async function updateComment(commentId: string, rawContent: string): Promise<void> {
  const client = requireClient()
  await requireUserId()
  const content = sanitizeCommentContent(rawContent)

  const { error } = await client
    .from('comments')
    .update({ content })
    .eq('id', commentId)

  if (error) throw new Error(error.message)
}

export async function deleteComment(commentId: string): Promise<void> {
  const client = requireClient()
  await requireUserId()

  const { error } = await client
    .from('comments')
    .update({ status: 'deleted', content: '' })
    .eq('id', commentId)

  if (error) throw new Error(error.message)
}

export async function moderateComment(commentId: string, status: CommentStatus): Promise<void> {
  const client = requireClient()
  await requireUserId()

  const payload =
    status === 'deleted' ? { status: 'deleted', content: '' } : { status }

  const { error } = await client
    .from('comments')
    .update(payload)
    .eq('id', commentId)

  if (error) throw new Error(error.message)
}

export async function setCommentReaction(
  commentId: string,
  reactionType: ReactionType | null,
): Promise<void> {
  const client = requireClient()
  const userId = await requireUserId()

  if (reactionType === null) {
    const { error } = await client
      .from('comment_reactions')
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const { error } = await client
    .from('comment_reactions')
    .upsert(
      { comment_id: commentId, user_id: userId, reaction_type: reactionType },
      { onConflict: 'user_id,comment_id' },
    )
  if (error) throw new Error(error.message)
}

// ============================================================================
// Follows (Authors & Publications)
// ============================================================================

export async function getAuthorFollowStatus(targetUserId: string): Promise<{
  followerCount: number
  followingCount: number
  isFollowing: boolean
  isSelf: boolean
}> {
  if (!supabase) {
    return { followerCount: 0, followingCount: 0, isFollowing: false, isSelf: false }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [followersRes, followingRes, selfRelRes] = await Promise.all([
    supabase
      .from('user_follows')
      .select('id', { count: 'exact', head: true })
      .eq('following_id', targetUserId),
    supabase
      .from('user_follows')
      .select('id', { count: 'exact', head: true })
      .eq('follower_id', targetUserId),
    user && user.id !== targetUserId
      ? supabase
          .from('user_follows')
          .select('id')
          .eq('follower_id', user.id)
          .eq('following_id', targetUserId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  return {
    followerCount: followersRes.count ?? 0,
    followingCount: followingRes.count ?? 0,
    isFollowing: Boolean(selfRelRes.data),
    isSelf: Boolean(user && user.id === targetUserId),
  }
}

export async function toggleAuthorFollow(targetUserId: string, nextFollow: boolean): Promise<boolean> {
  const client = requireClient()
  const userId = await requireUserId()
  if (userId === targetUserId) {
    throw new Error('You cannot follow your own profile.')
  }

  if (nextFollow) {
    const { error } = await client
      .from('user_follows')
      .upsert({ follower_id: userId, following_id: targetUserId }, { onConflict: 'follower_id,following_id', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
    return true
  }

  const { error } = await client
    .from('user_follows')
    .delete()
    .eq('follower_id', userId)
    .eq('following_id', targetUserId)
  if (error) throw new Error(error.message)
  return false
}

export async function listAuthorFollowers(authorId: string, limit = 50): Promise<FollowProfileItem[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('user_follows')
    .select('created_at, follower:profiles!user_follows_follower_id_fkey(id, username, display_name, avatar_url, bio)')
    .eq('following_id', authorId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error || !data) return []
  return data
    .map((row) => {
      const p = (Array.isArray(row.follower) ? row.follower[0] : row.follower) as
        | { id: string; username: string; display_name: string; avatar_url: string | null; bio: string | null }
        | undefined
      if (!p) return null
      return { ...p, followed_at: row.created_at }
    })
    .filter((item): item is FollowProfileItem => item !== null)
}

export async function listAuthorFollowing(authorId: string, limit = 50): Promise<FollowProfileItem[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('user_follows')
    .select('created_at, following:profiles!user_follows_following_id_fkey(id, username, display_name, avatar_url, bio)')
    .eq('follower_id', authorId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error || !data) return []
  return data
    .map((row) => {
      const p = (Array.isArray(row.following) ? row.following[0] : row.following) as
        | { id: string; username: string; display_name: string; avatar_url: string | null; bio: string | null }
        | undefined
      if (!p) return null
      return { ...p, followed_at: row.created_at }
    })
    .filter((item): item is FollowProfileItem => item !== null)
}

export async function getPublicationFollowStatus(publicationId: string): Promise<{
  followerCount: number
  isFollowing: boolean
}> {
  if (!supabase) return { followerCount: 0, isFollowing: false }
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [countRes, relRes] = await Promise.all([
    supabase
      .from('publication_follows')
      .select('id', { count: 'exact', head: true })
      .eq('publication_id', publicationId),
    user
      ? supabase
          .from('publication_follows')
          .select('id')
          .eq('follower_id', user.id)
          .eq('publication_id', publicationId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  return {
    followerCount: countRes.count ?? 0,
    isFollowing: Boolean(relRes.data),
  }
}

export async function togglePublicationFollow(publicationId: string, nextFollow: boolean): Promise<boolean> {
  const client = requireClient()
  const userId = await requireUserId()

  if (nextFollow) {
    const { error } = await client
      .from('publication_follows')
      .upsert(
        { follower_id: userId, publication_id: publicationId },
        { onConflict: 'follower_id,publication_id', ignoreDuplicates: true },
      )
    if (error) throw new Error(error.message)
    return true
  }

  const { error } = await client
    .from('publication_follows')
    .delete()
    .eq('follower_id', userId)
    .eq('publication_id', publicationId)
  if (error) throw new Error(error.message)
  return false
}

export async function listViewerFollowing(): Promise<{
  authors: FollowProfileItem[]
  publications: FollowedPublicationItem[]
}> {
  const client = requireClient()
  const userId = await requireUserId()

  const [authors, pubsRes] = await Promise.all([
    listAuthorFollowing(userId, 100),
    client
      .from('publication_follows')
      .select('created_at, publication:publications(id, name, slug, description, logo_url)')
      .eq('follower_id', userId)
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const publications: FollowedPublicationItem[] = []
  for (const row of pubsRes.data ?? []) {
    const pub = (Array.isArray(row.publication) ? row.publication[0] : row.publication) as
      | { id: string; name: string; slug: string; description: string | null; logo_url: string | null }
      | undefined
    if (pub) {
      publications.push({ ...pub, followed_at: row.created_at })
    }
  }

  return { authors, publications }
}

// ============================================================================
// Notifications & Preferences
// ============================================================================

export async function listNotifications(
  page = 1,
  pageSize = 20,
  unreadOnly = false,
): Promise<{ items: NotificationItem[]; unreadCount: number; total: number }> {
  const client = requireClient()
  const userId = await requireUserId()
  const from = (Math.max(1, page) - 1) * pageSize
  const to = from + pageSize - 1

  let query = client
    .from('notifications')
    .select('id, type, actor_id, article_id, comment_id, publication_id, payload, read_at, created_at', {
      count: 'exact',
    })
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .range(from, to)

  if (unreadOnly) {
    query = query.is('read_at', null)
  }

  const [listRes, unreadRes] = await Promise.all([
    query,
    client
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId)
      .is('read_at', null),
  ])

  if (listRes.error) throw new Error(listRes.error.message)

  const items: NotificationItem[] = (listRes.data ?? []).map((row) => ({
    id: row.id,
    type: row.type as NotificationType,
    actor_id: row.actor_id,
    article_id: row.article_id,
    comment_id: row.comment_id,
    publication_id: row.publication_id,
    payload:
      row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {},
    read_at: row.read_at,
    created_at: row.created_at,
  }))

  return {
    items,
    unreadCount: unreadRes.count ?? 0,
    total: listRes.count ?? items.length,
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const client = requireClient()
  const userId = await requireUserId()

  const { error } = await client
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('recipient_id', userId)
    .is('read_at', null)

  if (error) throw new Error(error.message)
}

export async function markAllNotificationsRead(): Promise<number> {
  const client = requireClient()
  await requireUserId()
  const { data, error } = await client.rpc('mark_all_notifications_read')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const client = requireClient()
  const userId = await requireUserId()

  const { data, error } = await client
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new Error(error.message)

  return (
    data ?? {
      user_id: userId,
      follow_author: true,
      article_reaction: true,
      article_comment: true,
      comment_reply: true,
      comment_reaction: true,
      followed_publish: true,
      updated_at: new Date().toISOString(),
    }
  )
}

export async function updateNotificationPreferences(
  updates: Partial<
    Pick<
      NotificationPreferences,
      | 'follow_author'
      | 'article_reaction'
      | 'article_comment'
      | 'comment_reply'
      | 'comment_reaction'
      | 'followed_publish'
    >
  >,
): Promise<NotificationPreferences> {
  const client = requireClient()
  const userId = await requireUserId()

  const { data, error } = await client
    .from('notification_preferences')
    .upsert({ user_id: userId, ...updates }, { onConflict: 'user_id' })
    .select('*')
    .single()

  if (error || !data) throw new Error(error?.message || 'Unable to save notification preferences.')
  return data
}

// ============================================================================
// Personalized Reader Feed & Reading History
// ============================================================================

export async function listPersonalizedFeed(
  page = 1,
  pageSize = 12,
): Promise<{ items: PublicArticleCardData[]; total: number; hasFollows: boolean }> {
  const client = requireClient()
  const userId = await requireUserId()

  const [authorFollowsRes, pubFollowsRes] = await Promise.all([
    client.from('user_follows').select('following_id').eq('follower_id', userId),
    client.from('publication_follows').select('publication_id').eq('follower_id', userId),
  ])

  const authorIds = (authorFollowsRes.data ?? []).map((r) => r.following_id)
  const pubIds = (pubFollowsRes.data ?? []).map((r) => r.publication_id)

  if (authorIds.length === 0 && pubIds.length === 0) {
    return { items: [], total: 0, hasFollows: false }
  }

  const orFilters: string[] = []
  if (authorIds.length > 0) orFilters.push(`author_id.in.(${authorIds.join(',')})`)
  if (pubIds.length > 0) orFilters.push(`publication_id.in.(${pubIds.join(',')})`)

  const from = (Math.max(1, page) - 1) * pageSize
  const to = from + pageSize - 1

  const { data, count, error } = await client
    .from('articles')
    .select(ARTICLE_CARD_SELECT, { count: 'exact' })
    .eq('status', 'published')
    .eq('visibility', 'public')
    .lte('published_at', new Date().toISOString())
    .or(orFilters.join(','))
    .order('published_at', { ascending: false })
    .range(from, to)

  if (error) throw new Error(error.message)

  const items = (data ?? [])
    .map(mapRawArticleCard)
    .filter((item): item is PublicArticleCardData => item !== null)

  return { items, total: count ?? items.length, hasFollows: true }
}

export async function recordArticleRead(articleId: string): Promise<void> {
  if (!supabase) return
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  await supabase.rpc('record_article_read', { p_article_id: articleId })
}

export async function listReadingHistory(
  page = 1,
  pageSize = 12,
): Promise<{ items: ReadingHistoryItem[]; total: number }> {
  const client = requireClient()
  const userId = await requireUserId()
  const from = (Math.max(1, page) - 1) * pageSize
  const to = from + pageSize - 1

  const { data, count, error } = await client
    .from('article_reading_history')
    .select(`id, article_id, last_read_at, read_count, article:articles!inner(${ARTICLE_CARD_SELECT})`, {
      count: 'exact',
    })
    .eq('user_id', userId)
    .eq('article.status', 'published')
    .order('last_read_at', { ascending: false })
    .range(from, to)

  if (error) throw new Error(error.message)

  const items: ReadingHistoryItem[] = []
  for (const row of data ?? []) {
    const card = mapRawArticleCard(row.article)
    if (card) {
      items.push({
        id: row.id,
        article_id: row.article_id,
        last_read_at: row.last_read_at,
        read_count: row.read_count,
        article: card,
      })
    }
  }

  return { items, total: count ?? items.length }
}

export async function removeReadingHistoryItem(articleId: string): Promise<void> {
  const client = requireClient()
  const userId = await requireUserId()

  const { error } = await client
    .from('article_reading_history')
    .delete()
    .eq('user_id', userId)
    .eq('article_id', articleId)

  if (error) throw new Error(error.message)
}

export async function clearReadingHistory(): Promise<void> {
  const client = requireClient()
  const userId = await requireUserId()

  const { error } = await client
    .from('article_reading_history')
    .delete()
    .eq('user_id', userId)

  if (error) throw new Error(error.message)
}
