import type { PublicationRole, Tables } from '@/types/database.types'

export type PublicationRecord = Tables<'publications'>
export type CategoryRecord = Tables<'categories'>

export interface PublicationWithRole {
  publication: PublicationRecord
  role: PublicationRole
  joinedAt: string
}

export interface PublicationMemberWithProfile {
  id: string
  publicationId: string
  userId: string
  role: PublicationRole
  joinedAt: string
  profile: {
    id: string
    username: string
    display_name: string
    avatar_url: string | null
  }
}

export interface PublicPublicationArticle {
  id: string
  slug: string
  title: string
  excerpt: string | null
  cover_image_url: string | null
  published_at: string | null
  author: {
    id: string
    username: string
    display_name: string
    avatar_url: string | null
  }
}

export interface PublicPublicationData {
  publication: Pick<
    PublicationRecord,
    'id' | 'name' | 'slug' | 'description' | 'website_url' | 'logo_url' | 'cover_image_url' | 'created_at'
  >
  categories: Pick<CategoryRecord, 'id' | 'name' | 'slug' | 'description'>[]
  articles: PublicPublicationArticle[]
  authors: {
    id: string
    username: string
    display_name: string
    avatar_url: string | null
  }[]
}

export interface CreatePublicationInput {
  name: string
  slug: string
  description?: string | null
  websiteUrl?: string | null
  logoUrl?: string | null
  coverImageUrl?: string | null
}

export interface UpdatePublicationInput {
  name: string
  slug: string
  description: string | null
  websiteUrl: string | null
  logoUrl?: string | null
  coverImageUrl?: string | null
}
