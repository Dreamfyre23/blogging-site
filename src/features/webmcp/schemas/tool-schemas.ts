import type { WebMCPJsonSchema } from '@/features/webmcp/types'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,198}[a-z0-9])?$/

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim())
}

export function isValidSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG_RE.test(value.trim().toLowerCase())
}

export function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const parsed = new URL(value.trim())
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

export function asStringArray(value: unknown, maxItems = 10): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, maxItems)
}

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024 // 10 MB

export function detectImageMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif'
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp'
  return null
}

export const LIST_ARTICLES_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    status: {
      type: 'string',
      enum: ['all', 'draft', 'pending_review', 'published', 'scheduled', 'archived'],
      description: 'Filter articles by workflow status.',
    },
    publication_id: {
      type: 'string',
      description: 'Optional publication UUID filter.',
    },
    search: {
      type: 'string',
      description: 'Optional search text matching article title.',
    },
    page: { type: 'integer', minimum: 1, default: 1 },
    page_size: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
  },
  additionalProperties: false,
}

export const GET_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the article to retrieve.' },
  },
  required: ['article_id'],
  additionalProperties: false,
}

export const CREATE_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Article title (1–200 characters).' },
    slug: { type: 'string', description: 'Optional lowercase hyphenated URL slug.' },
    excerpt: { type: 'string', description: 'Short summary/subtitle (max 600 characters).' },
    content: {
      type: 'object',
      description: 'Tiptap JSON document ({ type: "doc", content: [...] }). Defaults to empty doc.',
    },
    content_markdown_text: {
      type: 'string',
      description: 'Optional plain paragraph text converted into Tiptap JSON if content is omitted.',
    },
    cover_image_url: { type: 'string', description: 'Optional HTTPS cover image URL.' },
    publication_id: { type: ['string', 'null'], description: 'Optional publication UUID.' },
    category_id: { type: ['string', 'null'], description: 'Optional publication category UUID.' },
    tags: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 10 tag names.',
    },
    seo_title: { type: 'string', description: 'Optional SEO title (max 160 chars).' },
    seo_description: { type: 'string', description: 'Optional SEO meta description (max 320 chars).' },
    canonical_url: { type: 'string', description: 'Optional canonical URL override.' },
    visibility: { type: 'string', enum: ['public', 'unlisted'], default: 'public' },
    status: {
      type: 'string',
      enum: ['draft', 'pending_review'],
      default: 'draft',
      description: 'Defaults to draft. Use publish_article or schedule_article to publish.',
    },
  },
  required: ['title'],
  additionalProperties: false,
}

export const UPDATE_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the article to update.' },
    title: { type: 'string' },
    slug: { type: 'string' },
    excerpt: { type: 'string' },
    content: { type: 'object', description: 'Tiptap JSON document.' },
    cover_image_url: { type: ['string', 'null'] },
    publication_id: { type: ['string', 'null'] },
    category_id: { type: ['string', 'null'] },
    tags: { type: 'array', items: { type: 'string' } },
    seo_title: { type: 'string' },
    seo_description: { type: 'string' },
    canonical_url: { type: 'string' },
    visibility: { type: 'string', enum: ['public', 'unlisted'] },
  },
  required: ['article_id'],
  additionalProperties: false,
}

export const DELETE_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the article to permanently delete.' },
  },
  required: ['article_id'],
  additionalProperties: false,
}

export const PUBLISH_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the draft or pending_review article.' },
    visibility: { type: 'string', enum: ['public', 'unlisted'], default: 'public' },
  },
  required: ['article_id'],
  additionalProperties: false,
}

export const UNPUBLISH_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the published/scheduled article.' },
  },
  required: ['article_id'],
  additionalProperties: false,
}

export const SCHEDULE_ARTICLE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the article to schedule.' },
    scheduled_at: {
      type: 'string',
      description: 'Future ISO-8601 timestamp (e.g., 2027-01-15T09:00:00Z).',
    },
    visibility: { type: 'string', enum: ['public', 'unlisted'], default: 'public' },
  },
  required: ['article_id', 'scheduled_at'],
  additionalProperties: false,
}

export const UPLOAD_IMAGE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    base64_data: {
      type: 'string',
      description: 'Base64-encoded image bytes (optionally prefixed with data:image/...;base64,). Max 10 MB.',
    },
    mime_type: {
      type: 'string',
      enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
      description: 'Declared image MIME type (verified against magic bytes).',
    },
    kind: {
      type: 'string',
      enum: ['cover', 'inline'],
      default: 'inline',
      description: 'Intended usage for the uploaded article image.',
    },
  },
  required: ['base64_data', 'mime_type'],
  additionalProperties: false,
}

export const SET_COVER_IMAGE_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the article.' },
    image_url: {
      type: 'string',
      description: 'Public URL of an image already uploaded to your permitted Supabase Storage location.',
    },
  },
  required: ['article_id', 'image_url'],
  additionalProperties: false,
}

export const EMPTY_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {},
  additionalProperties: false,
}

export const GET_PUBLICATION_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    publication_id: { type: 'string', description: 'UUID of the publication.' },
  },
  required: ['publication_id'],
  additionalProperties: false,
}

export const UPDATE_SEO_SCHEMA: WebMCPJsonSchema = {
  type: 'object',
  properties: {
    article_id: { type: 'string', description: 'UUID of the article.' },
    seo_title: { type: 'string', description: 'Custom SEO title (max 160 chars).' },
    seo_description: { type: 'string', description: 'Custom SEO description (max 320 chars).' },
    canonical_url: { type: 'string', description: 'Optional canonical URL override.' },
    visibility: { type: 'string', enum: ['public', 'unlisted'] },
    tags: { type: 'array', items: { type: 'string' } },
    category_id: { type: ['string', 'null'] },
  },
  required: ['article_id'],
  additionalProperties: false,
}
