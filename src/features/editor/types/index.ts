import type { JSONContent } from '@tiptap/core'
import type { ArticleStatus, ArticleVisibility } from '@/types/database.types'

export type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error'

export interface ArticleDraftState {
  id: string | null
  title: string
  slug: string
  excerpt: string
  content: JSONContent
  coverImageUrl: string | null
  publicationId: string | null
  categoryId: string | null
  tags: string[]
  seoTitle: string
  seoDescription: string
  canonicalUrl: string
  status: ArticleStatus
  visibility: ArticleVisibility
  scheduledAt: string | null
  publishedAt: string | null
  reviewNote: string | null
  authorId: string | null
  updatedAt: string | null
}

export interface EditorStats {
  words: number
  characters: number
  readingTimeMinutes: number
}

export type ImageAlignment = 'left' | 'center' | 'right' | 'full'

export interface EditorImageAttrs {
  src: string
  alt: string
  title?: string | null
  caption: string
  align: ImageAlignment
  width: number
}
