export interface SocialLinks {
  website?: string
  github?: string
  x?: string
  linkedin?: string
}

export interface Author {
  id: string
  username: string
  name: string
  avatarUrl?: string
  avatarColor: string
  bio: string
  role: string
  location: string
  joinedAt: string
  followersCount: number
  followingCount: number
  articlesCount: number
  socialLinks: SocialLinks
  publicationIds: string[]
}

export interface Publication {
  id: string
  slug: string
  name: string
  tagline: string
  description: string
  bannerUrl: string
  accentColor: string
  initials: string
  domain: string
  followersCount: number
  articlesCount: number
  ownerId: string
  editorIds: string[]
  createdAt: string
}

export interface Topic {
  slug: string
  name: string
  description: string
  articlesCount: number
}

export type ArticleStatus = 'published' | 'draft'

export interface ArticleSection {
  id: string
  heading?: string
  paragraphs: string[]
  bullets?: string[]
  quote?: string
  code?: {
    language: string
    snippet: string
  }
}

export interface Article {
  id: string
  slug: string
  title: string
  subtitle: string
  excerpt: string
  coverUrl: string
  authorId: string
  publicationId?: string
  status: ArticleStatus
  featured?: boolean
  trending?: boolean
  publishedAt: string
  updatedAt: string
  readingTimeMinutes: number
  tags: string[]
  likesCount: number
  commentsCount: number
  bookmarksCount: number
  viewsCount: number
  sections: ArticleSection[]
}

export interface DashboardStats {
  totalArticles: number
  publishedArticles: number
  draftArticles: number
  totalViews: number
  viewsChangePercent: number
  followersCount: number
  followersChangePercent: number
}

export interface ViewsDataPoint {
  label: string
  views: number
}

export interface ApiTokenPlaceholder {
  id: string
  name: string
  prefix: string
  scopes: string[]
  createdAt: string
  lastUsedAt: string
}
