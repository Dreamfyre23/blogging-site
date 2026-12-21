import type { Json } from '@/types/database.types'

export interface PublicArticleCardData {
  id: string
  slug: string
  title: string
  excerpt: string | null
  cover_image_url: string | null
  published_at: string | null
  updated_at: string
  readingTimeMinutes: number
  author: {
    id: string
    username: string
    display_name: string
    avatar_url: string | null
  }
  publication: {
    id: string
    name: string
    slug: string
    logo_url: string | null
  } | null
  category: {
    id: string
    name: string
    slug: string
  } | null
  tags: { name: string; slug: string }[]
}

export interface FullPublicArticle extends PublicArticleCardData {
  content: Json
  seo_title: string | null
  seo_description: string | null
  canonical_url: string | null
  visibility: 'public' | 'unlisted'
  authorBio: string | null
  authorWebsite: string | null
  publicationDescription: string | null
  publicationWebsite: string | null
}

export function articleCanonicalPath(article: {
  slug: string
  author: { username: string }
  publication: { slug: string } | null
}): string {
  if (article.publication?.slug) {
    return `/p/${article.publication.slug}/${article.slug}`
  }
  return `/@${article.author.username}/${article.slug}`
}
