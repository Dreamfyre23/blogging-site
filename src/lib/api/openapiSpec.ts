import { API_RATE_LIMITS, API_SCOPES, PUBLIC_CLIENT_APP_KEY } from '@/lib/api/constants'

export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'Blogging Platform REST API',
    version: '1.0.0',
    description:
      'Programmatic publishing API for managing articles, scheduling, media uploads, publications, and author profiles. Authorize requests with a personal access token (Authorization: Bearer bp_live_...).',
  },
  servers: [{ url: '/api/v1', description: 'API v1 base path' }],
  security: [{ bearerAuth: [] }],
  tags: [
    { name: 'Articles', description: 'Create, read, update, delete, publish, unpublish, and schedule articles.' },
    { name: 'Media', description: 'Upload cover, inline, and authorized publication images.' },
    { name: 'Publications', description: 'List and inspect publications you belong to.' },
    { name: 'Profile', description: 'Read your author profile.' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'bp_live_<random>',
        description: `Personal API token created in /dashboard/developer. Optional non-secret client identifier header: X-App-Key: ${PUBLIC_CLIENT_APP_KEY} (never authorizes access).`,
      },
    },
    parameters: {
      IdempotencyKey: {
        name: 'Idempotency-Key',
        in: 'header',
        required: false,
        schema: { type: 'string', minLength: 8, maxLength: 128 },
        description: 'Optional unique key (24-hour TTL) preventing duplicate mutations on retries.',
      },
      ArticleId: {
        name: 'articleId',
        in: 'path',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      },
      PublicationId: {
        name: 'publicationId',
        in: 'path',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      },
    },
    schemas: {
      ErrorEnvelope: {
        type: 'object',
        required: ['success', 'error', 'meta'],
        properties: {
          success: { type: 'boolean', const: false },
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: {
                type: 'string',
                enum: [
                  'BAD_REQUEST',
                  'UNAUTHORIZED',
                  'TOKEN_REVOKED',
                  'TOKEN_EXPIRED',
                  'FORBIDDEN',
                  'INSUFFICIENT_SCOPE',
                  'NOT_FOUND',
                  'CONFLICT',
                  'IDEMPOTENCY_CONFLICT',
                  'PAYLOAD_TOO_LARGE',
                  'VALIDATION_ERROR',
                  'RATE_LIMITED',
                  'STORAGE_SERVER_KEY_MISSING',
                  'UPLOAD_FAILED',
                  'INTERNAL_ERROR',
                ],
              },
              message: { type: 'string' },
            },
          },
          meta: {
            type: 'object',
            required: ['request_id'],
            properties: { request_id: { type: 'string' } },
          },
        },
      },
      Article: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string', maxLength: 200 },
          slug: { type: 'string' },
          excerpt: { type: ['string', 'null'] },
          content: { type: 'object', description: 'Tiptap JSON document object.' },
          status: { type: 'string', enum: ['draft', 'pending_review', 'published', 'scheduled', 'archived'] },
          visibility: { type: 'string', enum: ['public', 'unlisted'] },
          cover_image_url: { type: ['string', 'null'], format: 'uri' },
          seo_title: { type: ['string', 'null'] },
          seo_description: { type: ['string', 'null'] },
          canonical_url: { type: ['string', 'null'], format: 'uri' },
          publication_id: { type: ['string', 'null'], format: 'uuid' },
          category_id: { type: ['string', 'null'], format: 'uuid' },
          author_id: { type: 'string', format: 'uuid' },
          canonical_path: { type: 'string' },
          published_at: { type: ['string', 'null'], format: 'date-time' },
          scheduled_at: { type: ['string', 'null'], format: 'date-time' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
          tags: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', format: 'uuid' },
                name: { type: 'string' },
                slug: { type: 'string' },
              },
            },
          },
        },
      },
      ArticleCreateInput: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 200 },
          slug: { type: 'string' },
          excerpt: { type: 'string', maxLength: 600 },
          content: { type: 'object', description: 'Tiptap JSON document (defaults to empty doc).' },
          cover_image_url: { type: 'string', format: 'uri' },
          publication_id: { type: ['string', 'null'], format: 'uuid' },
          category_id: { type: ['string', 'null'], format: 'uuid' },
          tags: { type: 'array', items: { type: 'string' }, maxItems: 10 },
          seo_title: { type: 'string', maxLength: 160 },
          seo_description: { type: 'string', maxLength: 320 },
          canonical_url: { type: 'string', format: 'uri' },
          visibility: { type: 'string', enum: ['public', 'unlisted'], default: 'public' },
          status: { type: 'string', enum: ['draft', 'pending_review'], default: 'draft' },
        },
      },
    },
  },
  'x-scopes': API_SCOPES,
  'x-rate-limits': {
    per_token_per_minute: API_RATE_LIMITS.perTokenPerMinute,
    per_user_per_minute: API_RATE_LIMITS.perUserPerMinute,
    headers: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset', 'Retry-After'],
  },
  'x-planned-webhooks': [
    'article.created',
    'article.updated',
    'article.published',
    'article.unpublished',
    'article.deleted',
  ],
  paths: {
    '/articles': {
      get: {
        tags: ['Articles'],
        summary: 'List accessible articles',
        description: 'Requires scope: articles:read.',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'page_size', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['draft', 'pending_review', 'published', 'scheduled', 'archived'] } },
          { name: 'publication_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['updated_desc', 'updated_asc', 'published_desc', 'created_desc', 'created_asc'] } },
          { name: 'from_date', in: 'query', schema: { type: 'string', format: 'date-time' } },
          { name: 'to_date', in: 'query', schema: { type: 'string', format: 'date-time' } },
        ],
        responses: {
          '200': { description: 'Paginated list of accessible articles.' },
          '401': { description: 'Unauthorized.' },
          '403': { description: 'Missing articles:read scope.' },
          '429': { description: 'Rate limit exceeded.' },
        },
      },
      post: {
        tags: ['Articles'],
        summary: 'Create a draft or pending_review article',
        description:
          'Requires scope: articles:write (plus media:write when uploading image files in multipart/form-data). author_id is always derived from the API token owner. Supports application/json or multipart/form-data with cover_image and inline images referenced via attachment://<filename>.',
        parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/ArticleCreateInput' } },
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  payload: { type: 'string', description: 'JSON string matching ArticleCreateInput.' },
                  title: { type: 'string', minLength: 1, maxLength: 200 },
                  content: { type: 'string', description: 'Tiptap JSON string (use attachment://<filename> in image attrs.src to map uploaded files).' },
                  cover_image: { type: 'string', format: 'binary', description: 'Header/cover image file (PNG, JPEG, WebP, GIF, max 10 MB).' },
                  images: { type: 'array', items: { type: 'string', format: 'binary' }, description: 'Inline image files referenced in content by attachment://<filename> or filename.' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Article created.' },
          '409': { description: 'Duplicate slug or idempotency key conflict.' },
          '413': { description: 'Payload exceeds 2 MB (JSON) / 25 MB (multipart).' },
          '422': { description: 'Validation error.' },
        },
      },
    },
    '/articles/{articleId}': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      get: {
        tags: ['Articles'],
        summary: 'Get article details',
        description: 'Requires scope: articles:read.',
        responses: { '200': { description: 'Article details.' }, '403': { description: 'Forbidden.' }, '404': { description: 'Not found.' } },
      },
      patch: {
        tags: ['Articles'],
        summary: 'Update an article',
        description: 'Requires scope: articles:write (plus media:write when uploading image files via multipart/form-data).',
        parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
        requestBody: {
          content: {
            'application/json': { schema: { type: 'object' } },
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  payload: { type: 'string' },
                  cover_image: { type: 'string', format: 'binary' },
                  images: { type: 'array', items: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Updated article.' }, '403': { description: 'Forbidden.' }, '404': { description: 'Not found.' }, '409': { description: 'Conflict.' } },
      },
      delete: {
        tags: ['Articles'],
        summary: 'Delete an article',
        description: 'Requires scope: articles:write.',
        responses: { '204': { description: 'Deleted.' }, '403': { description: 'Forbidden.' }, '404': { description: 'Not found.' } },
      },
    },
    '/articles/{articleId}/publish': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      post: {
        tags: ['Articles'],
        summary: 'Publish an article immediately',
        description: 'Requires scope: articles:publish. Contributors cannot publish.',
        parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { visibility: { type: 'string', enum: ['public', 'unlisted'] } },
              },
            },
          },
        },
        responses: { '200': { description: 'Published article.' }, '403': { description: 'Forbidden or missing scope.' }, '422': { description: 'Validation error.' } },
      },
    },
    '/articles/{articleId}/unpublish': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      post: {
        tags: ['Articles'],
        summary: 'Unpublish an article back to draft',
        description: 'Requires scope: articles:publish.',
        parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
        responses: { '200': { description: 'Unpublished article.' }, '403': { description: 'Forbidden.' } },
      },
    },
    '/articles/{articleId}/schedule': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      post: {
        tags: ['Articles'],
        summary: 'Schedule an article for future publication',
        description: 'Requires scope: articles:publish. Published automatically by pg_cron once scheduled_at arrives.',
        parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['scheduled_at'],
                properties: {
                  scheduled_at: { type: 'string', format: 'date-time' },
                  visibility: { type: 'string', enum: ['public', 'unlisted'] },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Scheduled article.' }, '422': { description: 'scheduled_at must be in the future.' } },
      },
    },
    '/media/upload': {
      post: {
        tags: ['Media'],
        summary: 'Upload an image (PNG, JPEG, WebP, GIF, max 10 MB)',
        description: 'Requires scope: media:write. Multipart form-data with "file", optional "kind" (cover|inline|logo|publication_cover), and optional "publication_id". Requires server-side SUPABASE_SERVICE_ROLE_KEY for headless uploads.',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['file'],
                properties: {
                  file: { type: 'string', format: 'binary' },
                  kind: { type: 'string', enum: ['cover', 'inline', 'logo', 'publication_cover'] },
                  publication_id: { type: 'string', format: 'uuid' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Image uploaded.' },
          '413': { description: 'Exceeds 10 MB.' },
          '422': { description: 'Unsupported MIME or magic-byte mismatch.' },
          '503': { description: 'Server storage key not configured.' },
        },
      },
    },
    '/publications': {
      get: {
        tags: ['Publications'],
        summary: 'List publications the token owner belongs to',
        description: 'Requires scope: publications:read.',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'page_size', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } },
        ],
        responses: { '200': { description: 'Paginated publications list.' } },
      },
    },
    '/publications/{publicationId}': {
      parameters: [{ $ref: '#/components/parameters/PublicationId' }],
      get: {
        tags: ['Publications'],
        summary: 'Get publication details, role, and categories',
        description: 'Requires scope: publications:read and membership in the publication.',
        responses: { '200': { description: 'Publication details.' }, '403': { description: 'Forbidden.' }, '404': { description: 'Not found.' } },
      },
    },
    '/profile': {
      get: {
        tags: ['Profile'],
        summary: 'Get the authenticated token owner profile',
        description: 'Requires scope: profile:read.',
        responses: { '200': { description: 'Author profile.' } },
      },
    },
    '/bookmarks': {
      get: {
        tags: ['Engagement'],
        summary: 'List your private bookmarked articles',
        description: 'Requires scope: articles:read.',
        responses: { '200': { description: 'Paginated bookmarks.' } },
      },
      post: {
        tags: ['Engagement'],
        summary: 'Bookmark a published article',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Bookmarked.' }, '404': { description: 'Article not found.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Remove an article bookmark',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Removed.' } },
      },
    },
    '/articles/{articleId}/bookmark': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      post: {
        tags: ['Engagement'],
        summary: 'Bookmark an article by ID',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Bookmarked.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Remove an article bookmark by ID',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Removed.' } },
      },
    },
    '/articles/{articleId}/reactions': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      post: {
        tags: ['Engagement'],
        summary: 'Set or change reaction (like or clap) on an article',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Reaction counts updated.' } },
      },
      put: {
        tags: ['Engagement'],
        summary: 'Set or change reaction on an article',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Reaction counts updated.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Remove your reaction from an article',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Reaction removed.' } },
      },
    },
    '/articles/{articleId}/comments': {
      parameters: [{ $ref: '#/components/parameters/ArticleId' }],
      get: {
        tags: ['Engagement'],
        summary: 'List published comments on an article',
        description: 'Requires scope: articles:read.',
        responses: { '200': { description: 'Paginated comments.' } },
      },
      post: {
        tags: ['Engagement'],
        summary: 'Create a comment or reply on an article',
        description: 'Requires scope: articles:write.',
        responses: { '201': { description: 'Comment created.' } },
      },
    },
    '/comments/{commentId}': {
      patch: {
        tags: ['Engagement'],
        summary: 'Edit your comment content or moderate comment status',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Comment updated.' }, '403': { description: 'Forbidden.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Soft-delete a comment (author or moderator)',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Comment deleted.' }, '403': { description: 'Forbidden.' } },
      },
    },
    '/comments/{commentId}/reactions': {
      post: {
        tags: ['Engagement'],
        summary: 'React to a published comment',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Comment reaction saved.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Remove your reaction from a comment',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Comment reaction removed.' } },
      },
    },
    '/authors/{userId}/follow': {
      post: {
        tags: ['Engagement'],
        summary: 'Follow an author profile',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Followed.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Unfollow an author profile',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Unfollowed.' } },
      },
    },
    '/publications/{publicationId}/follow': {
      parameters: [{ $ref: '#/components/parameters/PublicationId' }],
      post: {
        tags: ['Engagement'],
        summary: 'Follow a publication',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Followed.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Unfollow a publication',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Unfollowed.' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Engagement'],
        summary: 'List your in-app notifications',
        description: 'Requires scope: profile:read.',
        responses: { '200': { description: 'Notifications and unread_count.' } },
      },
    },
    '/notifications/{notificationId}/read': {
      post: {
        tags: ['Engagement'],
        summary: 'Mark a notification as read',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Marked read.' } },
      },
    },
    '/notifications/read-all': {
      post: {
        tags: ['Engagement'],
        summary: 'Mark all unread notifications as read',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'All marked read.' } },
      },
    },
    '/feed': {
      get: {
        tags: ['Engagement'],
        summary: 'Get personalized chronological reader feed',
        description: 'Requires scope: articles:read.',
        responses: { '200': { description: 'Deduplicated articles from followed authors and publications.' } },
      },
    },
    '/history': {
      get: {
        tags: ['Engagement'],
        summary: 'List your private reading history',
        description: 'Requires scope: articles:read.',
        responses: { '200': { description: 'Paginated reading history.' } },
      },
      delete: {
        tags: ['Engagement'],
        summary: 'Remove one entry (?article_id=) or clear reading history',
        description: 'Requires scope: articles:write.',
        responses: { '200': { description: 'Removed or cleared.' } },
      },
    },
  },
} as const
