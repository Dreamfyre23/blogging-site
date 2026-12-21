import type { ApiScope } from '@/types/database.types'

export const API_VERSION = 'v1'
export const API_BASE_PATH = '/api/v1'
export const TOKEN_PREFIX = 'bp_live_'

/**
 * Optional non-secret public client identifier documented for external clients.
 * It only identifies the calling application in logs and NEVER authorizes access.
 */
export const PUBLIC_CLIENT_APP_KEY = 'bp_pub_web_v1'

export const API_SCOPES: {
  value: ApiScope
  label: string
  description: string
}[] = [
  {
    value: 'articles:read',
    label: 'Read articles',
    description: 'List and retrieve drafts, scheduled, published, and accessible publication articles.',
  },
  {
    value: 'articles:write',
    label: 'Write articles',
    description: 'Create, update, and delete articles within your ownership or publication role.',
  },
  {
    value: 'articles:publish',
    label: 'Publish articles',
    description: 'Publish, unpublish, and schedule articles (contributors remain restricted).',
  },
  {
    value: 'media:write',
    label: 'Upload media',
    description: 'Upload cover, inline, and authorized publication images.',
  },
  {
    value: 'publications:read',
    label: 'Read publications',
    description: 'List and retrieve publications you belong to, including categories and roles.',
  },
  {
    value: 'profile:read',
    label: 'Read profile',
    description: 'Read your public author profile details.',
  },
]

export const ALL_API_SCOPES: ApiScope[] = API_SCOPES.map((s) => s.value)

export const API_RATE_LIMITS = {
  perTokenPerMinute: 60,
  perUserPerMinute: 120,
} as const

export const API_MAX_JSON_BYTES = 2 * 1024 * 1024 // 2 MB
export const API_MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const

export const EXTENSION_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
