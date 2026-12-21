import type { PublicArticleCardData } from '@/lib/publicArticleTypes'
import type { CommentStatus, NotificationType, ReactionType } from '@/types/database.types'

export interface ArticleEngagementSummary {
  like_count: number
  clap_count: number
  bookmark_count: number
  comment_count: number
  viewer_reaction: ReactionType | null
  viewer_bookmarked: boolean
}

export interface CommentAuthor {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
}

export interface EngagementComment {
  id: string
  article_id: string
  parent_id: string | null
  content: string
  status: CommentStatus
  edited_at: string | null
  moderated_at: string | null
  created_at: string
  author: CommentAuthor
  like_count: number
  clap_count: number
  viewer_reaction: ReactionType | null
  reply_count: number
  replies: EngagementComment[]
}

export interface FollowProfileItem {
  id: string
  username: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  followed_at: string
}

export interface FollowedPublicationItem {
  id: string
  name: string
  slug: string
  description: string | null
  logo_url: string | null
  followed_at: string
}

export interface NotificationItem {
  id: string
  type: NotificationType
  actor_id: string | null
  article_id: string | null
  comment_id: string | null
  publication_id: string | null
  payload: Record<string, unknown>
  read_at: string | null
  created_at: string
}

export interface NotificationPreferences {
  user_id: string
  follow_author: boolean
  article_reaction: boolean
  article_comment: boolean
  comment_reply: boolean
  comment_reaction: boolean
  followed_publish: boolean
  updated_at: string
}

export interface ReadingHistoryItem {
  id: string
  article_id: string
  last_read_at: string
  read_count: number
  article: PublicArticleCardData
}

export interface BookmarkedArticleItem {
  id: string
  article_id: string
  created_at: string
  article: PublicArticleCardData
}
