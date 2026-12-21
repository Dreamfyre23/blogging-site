import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { API_MAX_IMAGE_BYTES, API_RATE_LIMITS, API_SCOPES, EXTENSION_BY_MIME } from '@/lib/api/constants'
import { OPENAPI_SPEC } from '@/lib/api/openapiSpec'
import { createServerStorageAdminClient, type GatewayResult } from '@/lib/api/supabaseGateway'
import {
  buildSafeStoragePath,
  detectImageMimeFromBytes,
  isAllowedImageMime,
} from '@/lib/api/validation/requests'
import { executeMcpBackendAction, type McpAuthCredentials } from '@/lib/mcp/auth'
import { MCP_TOOLS_CATALOG } from '@/lib/mcp/catalog'

const tiptapDocSchema = z
  .object({
    type: z.literal('doc'),
    content: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .passthrough()

function toMcpToolResult(res: GatewayResult): CallToolResult {
  if (!res.ok) {
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              error: {
                code: res.error_code || 'ERROR',
                message: res.error_message || 'Operation failed.',
                status: res.status,
              },
            },
            null,
            2,
          ),
        },
      ],
    }
  }

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(
          res.pagination ? { data: res.data, pagination: res.pagination } : { data: res.data },
          null,
          2,
        ),
      },
    ],
  }
}

function buildDocFromMarkdown(text: string): Record<string, unknown> {
  return {
    type: 'doc',
    content: text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
  }
}

async function requestClientConfirmation(
  server: McpServer,
  confirmedFlag: boolean | undefined,
  actionPrompt: string,
): Promise<{ approved: true } | { approved: false; result: CallToolResult }> {
  if (confirmedFlag === true) {
    return { approved: true }
  }
  if (confirmedFlag === false) {
    return {
      approved: false,
      result: {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              error: { code: 'USER_CANCELLED', message: 'Operation cancelled because confirm=false.' },
            }),
          },
        ],
      },
    }
  }

  // Attempt native MCP elicitation if the connected client supports it
  try {
    const caps = server.server.getClientCapabilities()
    if (caps?.elicitation) {
      const elicit = await server.server.elicitInput({
        message: actionPrompt,
        requestedSchema: {
          type: 'object',
          properties: {
            confirm: {
              type: 'boolean',
              title: 'Confirm',
              description: 'Set to true to proceed.',
              default: false,
            },
          },
          required: ['confirm'],
        },
      })
      if (elicit.action === 'accept' && elicit.content?.confirm === true) {
        return { approved: true }
      }
      return {
        approved: false,
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: { code: 'USER_CANCELLED', message: 'User declined confirmation.' },
              }),
            },
          ],
        },
      }
    }
  } catch {
    // Client does not support elicitation — fall through to explicit confirm prompt
  }

  return {
    approved: false,
    result: {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              confirmation_required: true,
              message: `${actionPrompt} Ask the user for explicit approval, then re-invoke this tool with confirm=true.`,
            },
            null,
            2,
          ),
        },
      ],
    },
  }
}

export function createBloggingMcpServer(
  creds: McpAuthCredentials,
  requestId: string,
  serverOrigin: string,
): McpServer {
  const server = new McpServer(
    {
      name: 'blogging-platform-mcp',
      version: '1.0.0',
    },
    {
      instructions:
        'Remote MCP server for Blogging Platform. Respect user permissions, keep new articles as drafts unless explicitly asked to publish/schedule, and obtain explicit user confirmation before publishing, unpublishing, scheduling, or deleting articles.',
    },
  )

  const run = (action: string, payload: Record<string, unknown> = {}) =>
    executeMcpBackendAction(creds, action, payload, requestId)

  // ==========================================================================
  // 1. Article Management Tools (8)
  // ==========================================================================

  server.registerTool(
    'list_articles',
    {
      title: 'List Articles',
      description: 'List articles accessible to the authenticated user with pagination, status, publication, search, and sorting.',
      inputSchema: {
        status: z.enum(['draft', 'pending_review', 'published', 'scheduled', 'archived']).optional(),
        publication_id: z.string().uuid().optional(),
        search: z.string().max(200).optional(),
        sort: z.enum(['updated_desc', 'updated_asc', 'published_desc', 'created_desc', 'created_asc']).optional(),
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('articles.list', args)),
  )

  server.registerTool(
    'get_article',
    {
      title: 'Get Article',
      description: 'Retrieve full details and Tiptap JSON content of an accessible article by its UUID.',
      inputSchema: {
        article_id: z.string().uuid().describe('UUID of the article'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ article_id }) => toMcpToolResult(await run('articles.get', { article_id })),
  )

  server.registerTool(
    'create_article',
    {
      title: 'Create Article',
      description:
        'Create a new article (defaults to draft). Accepts structured Tiptap JSON content or plain content_markdown paragraphs. Never auto-publishes.',
      inputSchema: {
        title: z.string().min(1).max(200),
        slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,198}[a-z0-9])?$/).optional(),
        excerpt: z.string().max(600).optional(),
        content: tiptapDocSchema.optional(),
        content_markdown: z.string().max(100_000).optional(),
        cover_image_url: z.string().url().optional(),
        publication_id: z.string().uuid().nullable().optional(),
        category_id: z.string().uuid().nullable().optional(),
        tags: z.array(z.string().min(1).max(50)).max(10).optional(),
        seo_title: z.string().max(160).optional(),
        seo_description: z.string().max(320).optional(),
        canonical_url: z.string().url().optional(),
        visibility: z.enum(['public', 'unlisted']).default('public'),
        status: z.enum(['draft', 'pending_review']).default('draft'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ content_markdown, content, ...rest }) => {
      const resolvedContent =
        content ?? (content_markdown ? buildDocFromMarkdown(content_markdown) : undefined)
      return toMcpToolResult(
        await run('articles.create', {
          ...rest,
          ...(resolvedContent ? { content: resolvedContent } : {}),
        }),
      )
    },
  )

  server.registerTool(
    'update_article',
    {
      title: 'Update Article',
      description: 'Update an existing authorized article’s title, slug, excerpt, Tiptap JSON content, tags, publication, category, visibility, or status.',
      inputSchema: {
        article_id: z.string().uuid(),
        title: z.string().min(1).max(200).optional(),
        slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,198}[a-z0-9])?$/).optional(),
        excerpt: z.string().max(600).nullable().optional(),
        content: tiptapDocSchema.optional(),
        cover_image_url: z.string().url().nullable().optional(),
        publication_id: z.string().uuid().nullable().optional(),
        category_id: z.string().uuid().nullable().optional(),
        tags: z.array(z.string().min(1).max(50)).max(10).optional(),
        seo_title: z.string().max(160).nullable().optional(),
        seo_description: z.string().max(320).nullable().optional(),
        canonical_url: z.string().url().nullable().optional(),
        visibility: z.enum(['public', 'unlisted']).optional(),
        status: z.enum(['draft', 'pending_review', 'archived']).optional(),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('articles.update', args)),
  )

  server.registerTool(
    'delete_article',
    {
      title: 'Delete Article',
      description: 'Permanently delete an authorized article. Requires explicit user confirmation.',
      inputSchema: {
        article_id: z.string().uuid(),
        confirm: z.boolean().optional().describe('Set to true only after the user explicitly confirmed deletion.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ article_id, confirm }) => {
      const check = await requestClientConfirmation(
        server,
        confirm,
        `Permanently delete article ${article_id}? This cannot be undone.`,
      )
      if (!check.approved) return check.result
      return toMcpToolResult(await run('articles.delete', { article_id }))
    },
  )

  server.registerTool(
    'publish_article',
    {
      title: 'Publish Article',
      description: 'Publish an article immediately through the platform publishing workflow. Requires explicit user confirmation.',
      inputSchema: {
        article_id: z.string().uuid(),
        visibility: z.enum(['public', 'unlisted']).optional(),
        confirm: z.boolean().optional().describe('Set to true only after the user explicitly confirmed publishing.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ article_id, visibility, confirm }) => {
      const check = await requestClientConfirmation(
        server,
        confirm,
        `Publish article ${article_id} (${visibility ?? 'current visibility'}) now?`,
      )
      if (!check.approved) return check.result
      return toMcpToolResult(await run('articles.publish', { article_id, visibility }))
    },
  )

  server.registerTool(
    'unpublish_article',
    {
      title: 'Unpublish Article',
      description: 'Unpublish an article back to draft status. Requires explicit user confirmation.',
      inputSchema: {
        article_id: z.string().uuid(),
        confirm: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ article_id, confirm }) => {
      const check = await requestClientConfirmation(
        server,
        confirm,
        `Unpublish article ${article_id} back to draft?`,
      )
      if (!check.approved) return check.result
      return toMcpToolResult(await run('articles.unpublish', { article_id }))
    },
  )

  server.registerTool(
    'schedule_article',
    {
      title: 'Schedule Article',
      description: 'Schedule an article for future automatic publication via pg_cron. Requires a future ISO-8601 scheduled_at timestamp and confirmation.',
      inputSchema: {
        article_id: z.string().uuid(),
        scheduled_at: z.string().datetime({ offset: true }).describe('Future ISO-8601 UTC/offset timestamp'),
        visibility: z.enum(['public', 'unlisted']).optional(),
        confirm: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ article_id, scheduled_at, visibility, confirm }) => {
      const check = await requestClientConfirmation(
        server,
        confirm,
        `Schedule article ${article_id} for publication at ${scheduled_at}?`,
      )
      if (!check.approved) return check.result
      return toMcpToolResult(
        await run('articles.schedule', { article_id, scheduled_at, visibility }),
      )
    },
  )

  // ==========================================================================
  // 2. Media Management Tools (3)
  // ==========================================================================

  server.registerTool(
    'upload_article_image',
    {
      title: 'Upload Article Image',
      description: 'Upload a base64 PNG, JPEG, WebP, or GIF image (max 10 MB, magic-byte verified) into the user’s permitted Supabase Storage folder.',
      inputSchema: {
        base64_data: z.string().min(16),
        mime_type: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
        kind: z.enum(['cover', 'inline']).default('inline'),
        publication_id: z.string().uuid().optional(),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ base64_data, mime_type, kind, publication_id }) => {
      const raw = base64_data.includes(',')
        ? base64_data.slice(base64_data.indexOf(',') + 1)
        : base64_data
      const buffer = Buffer.from(raw, 'base64')
      if (buffer.length === 0) {
        return toMcpToolResult({ ok: false, status: 422, error_code: 'VALIDATION_ERROR', error_message: 'Empty or invalid base64 image payload.' })
      }
      if (buffer.length > API_MAX_IMAGE_BYTES) {
        return toMcpToolResult({ ok: false, status: 413, error_code: 'PAYLOAD_TOO_LARGE', error_message: 'Image exceeds 10 MB limit.' })
      }

      const detectedMime = detectImageMimeFromBytes(new Uint8Array(buffer))
      if (!detectedMime || !isAllowedImageMime(detectedMime) || detectedMime !== mime_type) {
        return toMcpToolResult({
          ok: false,
          status: 422,
          error_code: 'VALIDATION_ERROR',
          error_message: 'Invalid image bytes or mismatch between declared mime_type and file signature.',
        })
      }

      const prep = await run('media.prepare', { kind, ...(publication_id ? { publication_id } : {}) })
      if (!prep.ok || !prep.data || typeof prep.data !== 'object') {
        return toMcpToolResult(prep)
      }

      const admin = createServerStorageAdminClient()
      if (!admin) {
        return toMcpToolResult({
          ok: false,
          status: 503,
          error_code: 'STORAGE_SERVER_KEY_MISSING',
          error_message: 'Headless MCP image uploads require SUPABASE_SERVICE_ROLE_KEY in the server environment.',
        })
      }

      const prepData = prep.data as {
        user_id: string
        bucket: 'article-images' | 'publication-assets'
        publication_id?: string
      }
      const ext = EXTENSION_BY_MIME[detectedMime] || 'png'
      const folder = prepData.bucket === 'publication-assets' && prepData.publication_id
        ? prepData.publication_id
        : prepData.user_id
      const storagePath = buildSafeStoragePath(folder, kind, ext)

      const { error: upErr } = await admin.storage.from(prepData.bucket).upload(storagePath, buffer, {
        contentType: detectedMime,
        cacheControl: '3600',
        upsert: false,
      })

      if (upErr) {
        await run('log.record', { log_action: 'media.upload', log_status: 500, log_error_code: 'UPLOAD_FAILED' })
        return toMcpToolResult({ ok: false, status: 500, error_code: 'UPLOAD_FAILED', error_message: 'Failed to store uploaded image.' })
      }

      const { data: pubUrl } = admin.storage.from(prepData.bucket).getPublicUrl(storagePath)
      await run('log.record', { log_action: 'media.upload', log_status: 201 })

      return toMcpToolResult({
        ok: true,
        status: 201,
        data: {
          url: pubUrl.publicUrl,
          bucket: prepData.bucket,
          path: storagePath,
          mime_type: detectedMime,
          size_bytes: buffer.length,
        },
      })
    },
  )

  server.registerTool(
    'set_cover_image',
    {
      title: 'Set Cover Image',
      description: 'Attach an image from your permitted Supabase Storage location as an article cover image.',
      inputSchema: {
        article_id: z.string().uuid(),
        image_url: z.string().url(),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('media.set_cover', args)),
  )

  server.registerTool(
    'list_uploaded_images',
    {
      title: 'List Uploaded Images',
      description: 'List images uploaded inside the authenticated user’s own article-images folder.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const res = await run('media.list')
      if (!res.ok || !Array.isArray(res.data)) return toMcpToolResult(res)
      const supaUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '')
      const enriched = (res.data as Record<string, unknown>[]).map((item) => ({
        ...item,
        public_url: supaUrl && typeof item.path === 'string'
          ? `${supaUrl}/storage/v1/object/public/article-images/${item.path}`
          : null,
      }))
      return toMcpToolResult({ ...res, data: enriched })
    },
  )

  // ==========================================================================
  // 3. Publication Management Tools (4)
  // ==========================================================================

  server.registerTool(
    'list_publications',
    {
      title: 'List Publications',
      description: 'List publications the authenticated user is a member of.',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('publications.list', args)),
  )

  server.registerTool(
    'get_publication',
    {
      title: 'Get Publication',
      description: 'Retrieve publication metadata, your role, categories, and member count.',
      inputSchema: { publication_id: z.string().uuid() },
      annotations: { readOnlyHint: true },
    },
    async ({ publication_id }) => toMcpToolResult(await run('publications.get', { publication_id })),
  )

  server.registerTool(
    'list_publication_categories',
    {
      title: 'List Publication Categories',
      description: 'List categories belonging to a publication the user is a member of.',
      inputSchema: { publication_id: z.string().uuid() },
      annotations: { readOnlyHint: true },
    },
    async ({ publication_id }) => {
      const res = await run('publications.get', { publication_id })
      if (!res.ok || !res.data || typeof res.data !== 'object') return toMcpToolResult(res)
      const pub = res.data as { categories?: unknown }
      return toMcpToolResult({ ok: true, status: 200, data: { categories: pub.categories ?? [] } })
    },
  )

  server.registerTool(
    'list_publication_members',
    {
      title: 'List Publication Members',
      description: 'List publication team roles and public profiles (emails and private details are omitted).',
      inputSchema: { publication_id: z.string().uuid() },
      annotations: { readOnlyHint: true },
    },
    async ({ publication_id }) => toMcpToolResult(await run('publications.members', { publication_id })),
  )

  // ==========================================================================
  // 4. SEO Management Tools (3)
  // ==========================================================================

  server.registerTool(
    'get_article_seo',
    {
      title: 'Get Article SEO',
      description: 'Retrieve SEO title, SEO description, canonical URL, visibility, category, and tags for an accessible article.',
      inputSchema: { article_id: z.string().uuid() },
      annotations: { readOnlyHint: true },
    },
    async ({ article_id }) => toMcpToolResult(await run('seo.get', { article_id })),
  )

  server.registerTool(
    'update_article_seo',
    {
      title: 'Update Article SEO',
      description: 'Update SEO title, SEO description, canonical URL, visibility, tags, or category on an accessible article.',
      inputSchema: {
        article_id: z.string().uuid(),
        seo_title: z.string().max(160).nullable().optional(),
        seo_description: z.string().max(320).nullable().optional(),
        canonical_url: z.string().url().nullable().optional(),
        visibility: z.enum(['public', 'unlisted']).optional(),
        tags: z.array(z.string().min(1).max(50)).max(10).optional(),
        category_id: z.string().uuid().nullable().optional(),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('seo.update', args)),
  )

  server.registerTool(
    'list_article_tags',
    {
      title: 'List Article Tags',
      description: 'List normalized tags available on the platform.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => toMcpToolResult(await run('tags.list')),
  )

  // ==========================================================================
  // 5. Account Management Tools (2)
  // ==========================================================================

  server.registerTool(
    'get_my_profile',
    {
      title: 'Get My Profile',
      description: 'Retrieve the authenticated user’s public author profile.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => toMcpToolResult(await run('profile.get')),
  )

  server.registerTool(
    'get_my_permissions',
    {
      title: 'Get My Permissions',
      description: 'Retrieve granted scopes and publication role permissions for the current authenticated credential.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => toMcpToolResult(await run('account.permissions')),
  )

  // ==========================================================================
  // 5b. Reader Engagement Tools (21)
  // ==========================================================================

  server.registerTool(
    'list_bookmarks',
    {
      title: 'List Bookmarks',
      description: 'List articles bookmarked by the authenticated user (paginated).',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('bookmarks.list', args)),
  )

  server.registerTool(
    'bookmark_article',
    {
      title: 'Bookmark Article',
      description: 'Save a published article to the user’s private bookmarks.',
      inputSchema: { article_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ article_id }) => toMcpToolResult(await run('bookmarks.add', { article_id })),
  )

  server.registerTool(
    'remove_bookmark',
    {
      title: 'Remove Bookmark',
      description: 'Remove an article from the user’s private bookmarks.',
      inputSchema: { article_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ article_id }) => toMcpToolResult(await run('bookmarks.remove', { article_id })),
  )

  server.registerTool(
    'react_to_article',
    {
      title: 'React to Article',
      description: 'Add or change a reaction (like or clap) on a published article.',
      inputSchema: {
        article_id: z.string().uuid(),
        reaction_type: z.enum(['like', 'clap']).default('like'),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('reactions.set', args)),
  )

  server.registerTool(
    'remove_article_reaction',
    {
      title: 'Remove Article Reaction',
      description: 'Remove the current user’s reaction from an article.',
      inputSchema: { article_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ article_id }) => toMcpToolResult(await run('reactions.remove', { article_id })),
  )

  server.registerTool(
    'list_comments',
    {
      title: 'List Comments',
      description: 'List published comments on an accessible published article.',
      inputSchema: {
        article_id: z.string().uuid(),
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('comments.list', args)),
  )

  server.registerTool(
    'create_comment',
    {
      title: 'Create Comment',
      description: 'Post a comment or threaded reply on a published article.',
      inputSchema: {
        article_id: z.string().uuid(),
        content: z.string().min(1).max(4000),
        parent_id: z.string().uuid().nullable().optional(),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('comments.create', args)),
  )

  server.registerTool(
    'edit_comment',
    {
      title: 'Edit Comment',
      description: 'Edit the text of one of your own existing comments.',
      inputSchema: {
        comment_id: z.string().uuid(),
        content: z.string().min(1).max(4000),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('comments.update', args)),
  )

  server.registerTool(
    'delete_comment',
    {
      title: 'Delete Comment',
      description: 'Delete a comment (allowed for the comment author, article author, or publication owner/admin/editor). Requests confirmation.',
      inputSchema: {
        comment_id: z.string().uuid(),
        confirm: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ comment_id, confirm }) => {
      const gate = await requestClientConfirmation(
        server,
        confirm,
        `Delete comment ${comment_id}?`,
      )
      if (!gate.approved) return gate.result
      return toMcpToolResult(await run('comments.delete', { comment_id }))
    },
  )

  server.registerTool(
    'moderate_comment',
    {
      title: 'Moderate Comment',
      description: 'Update a comment status (published, hidden, pending, deleted) as article author or publication editor/admin/owner.',
      inputSchema: {
        comment_id: z.string().uuid(),
        status: z.enum(['pending', 'published', 'hidden', 'deleted']),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('comments.moderate', args)),
  )

  server.registerTool(
    'react_to_comment',
    {
      title: 'React to Comment',
      description: 'Add, change, or remove (none) a reaction on a published comment.',
      inputSchema: {
        comment_id: z.string().uuid(),
        reaction_type: z.enum(['like', 'clap', 'none']).default('like'),
      },
      annotations: { readOnlyHint: false },
    },
    async (args) => toMcpToolResult(await run('comments.react', args)),
  )

  server.registerTool(
    'follow_author',
    {
      title: 'Follow Author',
      description: 'Follow an author profile by user UUID.',
      inputSchema: { user_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ user_id }) => toMcpToolResult(await run('follows.follow_author', { user_id })),
  )

  server.registerTool(
    'unfollow_author',
    {
      title: 'Unfollow Author',
      description: 'Unfollow an author profile by user UUID.',
      inputSchema: { user_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ user_id }) => toMcpToolResult(await run('follows.unfollow_author', { user_id })),
  )

  server.registerTool(
    'follow_publication',
    {
      title: 'Follow Publication',
      description: 'Follow a publication by publication UUID.',
      inputSchema: { publication_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ publication_id }) =>
      toMcpToolResult(await run('follows.follow_publication', { publication_id })),
  )

  server.registerTool(
    'unfollow_publication',
    {
      title: 'Unfollow Publication',
      description: 'Unfollow a publication by publication UUID.',
      inputSchema: { publication_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ publication_id }) =>
      toMcpToolResult(await run('follows.unfollow_publication', { publication_id })),
  )

  server.registerTool(
    'list_notifications',
    {
      title: 'List Notifications',
      description: 'Retrieve the authenticated user’s in-app notifications and unread count.',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
        unread_only: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('notifications.list', args)),
  )

  server.registerTool(
    'mark_notification_read',
    {
      title: 'Mark Notification Read',
      description: 'Mark a specific notification as read.',
      inputSchema: { notification_id: z.string().uuid() },
      annotations: { readOnlyHint: false },
    },
    async ({ notification_id }) =>
      toMcpToolResult(await run('notifications.mark_read', { notification_id })),
  )

  server.registerTool(
    'mark_all_notifications_read',
    {
      title: 'Mark All Notifications Read',
      description: 'Mark all unread notifications for the authenticated user as read.',
      inputSchema: {},
      annotations: { readOnlyHint: false },
    },
    async () => toMcpToolResult(await run('notifications.mark_all_read')),
  )

  server.registerTool(
    'get_reader_feed',
    {
      title: 'Get Reader Feed',
      description: 'Retrieve the personalized chronological feed of public articles from followed authors and publications.',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('feed.list', args)),
  )

  server.registerTool(
    'list_reading_history',
    {
      title: 'List Reading History',
      description: 'Retrieve the authenticated user’s private article reading history.',
      inputSchema: {
        page: z.number().int().min(1).optional(),
        page_size: z.number().int().min(1).max(50).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => toMcpToolResult(await run('history.list', args)),
  )

  server.registerTool(
    'clear_reading_history',
    {
      title: 'Clear Reading History',
      description: 'Clear all items (or one article if article_id is supplied) from your private reading history.',
      inputSchema: {
        article_id: z.string().uuid().optional(),
        confirm: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ article_id, confirm }) => {
      const gate = await requestClientConfirmation(
        server,
        confirm,
        article_id
          ? `Remove article ${article_id} from reading history?`
          : 'Clear your entire reading history?',
      )
      if (!gate.approved) return gate.result
      return toMcpToolResult(
        article_id
          ? await run('history.remove', { article_id })
          : await run('history.clear'),
      )
    },
  )

  // ==========================================================================
  // 6. MCP Resources (Public Capabilities & Reference Docs — No Private Data)
  // ==========================================================================

  server.registerResource(
    'platform-capabilities',
    'blogging://platform/capabilities',
    {
      title: 'Platform Capabilities',
      description: 'Overview of remote MCP transport, scopes, rate limits, and available tools.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              mcp_endpoint: `${serverOrigin}/mcp`,
              transport: 'streamable-http',
              oauth_authorization_server: `${serverOrigin}/.well-known/oauth-authorization-server`,
              scopes: API_SCOPES,
              rate_limits: API_RATE_LIMITS,
              tools: MCP_TOOLS_CATALOG.map((t) => ({ name: t.name, scope: t.scope, category: t.category })),
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'article-statuses',
    'blogging://platform/article-statuses',
    {
      title: 'Article Workflow Statuses',
      description: 'Valid article statuses, visibility values, and transition guidelines.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              statuses: ['draft', 'pending_review', 'published', 'scheduled', 'archived'],
              visibility: ['public', 'unlisted'],
              notes: [
                'New articles default to draft.',
                'Use publish_article, unpublish_article, or schedule_article to change publishing state.',
                'Contributors can create drafts and submit pending_review, but cannot publish or schedule independently.',
              ],
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'content-formats',
    'blogging://platform/content-formats',
    {
      title: 'Tiptap Content Formats',
      description: 'Supported Tiptap JSON nodes and marks for article content.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              root: { type: 'doc', content: [] },
              supported_nodes: [
                'paragraph', 'heading (level 1-6)', 'bulletList', 'orderedList',
                'listItem', 'blockquote', 'codeBlock (language attr)', 'horizontalRule',
                'table', 'tableRow', 'tableHeader', 'tableCell',
                'image (src, alt, caption, align, width)',
              ],
              supported_marks: ['bold', 'italic', 'underline', 'strike', 'code', 'highlight', 'link', 'subscript', 'superscript'],
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'publication-roles',
    'blogging://platform/publication-roles',
    {
      title: 'Publication Roles & Permissions',
      description: 'Role matrix for multi-author publications.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              roles: {
                owner: 'Full publication control, settings, member management, and article publishing.',
                admin: 'Manage publication settings, members (below owner), and publish/manage articles.',
                editor: 'Create, edit, review, schedule, and publish publication articles.',
                author: 'Create, edit, schedule, and publish their own articles in the publication.',
                contributor: 'Create drafts and submit for review; cannot publish or schedule independently.',
              },
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'api-docs',
    'blogging://platform/api-docs',
    {
      title: 'REST API v1 Documentation',
      description: 'OpenAPI 3.1 specification for the underlying REST API v1.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(OPENAPI_SPEC, null, 2),
        },
      ],
    }),
  )

  // ==========================================================================
  // 7. MCP Prompts (5)
  // ==========================================================================

  server.registerPrompt(
    'create_blog_article',
    {
      title: 'Create Blog Article',
      description: 'Guide the assistant to draft a structured Tiptap JSON blog article.',
      argsSchema: {
        topic: z.string().describe('Topic or working title for the article'),
        publication_id: z.string().optional().describe('Optional publication UUID'),
        tone: z.string().optional().describe('Optional writing tone (e.g., technical, concise)'),
      },
    },
    ({ topic, publication_id, tone }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Draft a new blog article about "${topic}" using create_article (keep status="draft").`,
              tone ? `Use a ${tone} tone.` : '',
              publication_id ? `Target publication_id: ${publication_id}. Check list_publication_categories first.` : '',
              'Structure the body as valid Tiptap JSON with headings and clear paragraphs, include an excerpt, and suggest up to 5 relevant tags.',
            ]
              .filter(Boolean)
              .join(' '),
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'update_existing_article',
    {
      title: 'Update Existing Article',
      description: 'Inspect and update an existing article safely.',
      argsSchema: {
        article_id: z.string().describe('UUID of the article to edit'),
        goal: z.string().describe('Requested improvements or edits'),
      },
    },
    ({ article_id, goal }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `First call get_article for article_id="${article_id}" to read its current title, excerpt, and Tiptap JSON content. Then apply the requested changes (${goal}) with update_article without accidentally clearing existing metadata.`,
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'optimize_article_seo',
    {
      title: 'Optimize Article SEO',
      description: 'Audit and update SEO title, description, tags, and visibility.',
      argsSchema: {
        article_id: z.string().describe('UUID of the article'),
      },
    },
    ({ article_id }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Call get_article and get_article_seo for article_id="${article_id}", plus list_article_tags. Propose concise seo_title (<=60 chars), seo_description (<=155 chars), and relevant tags, then apply them via update_article_seo.`,
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'prepare_article_for_publication',
    {
      title: 'Prepare Article for Publication',
      description: 'Run a pre-publication readiness check on an article.',
      argsSchema: {
        article_id: z.string().describe('UUID of the article'),
      },
    },
    ({ article_id }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Inspect article_id="${article_id}" via get_article and get_my_permissions. Verify non-empty title, clean slug, excerpt, cover_image_url, tags, and SEO fields. Report any gaps and ask the user whether to publish now or schedule.`,
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    'publish_approved_articles',
    {
      title: 'Publish Approved Articles',
      description: 'List pending review or draft articles and publish approved ones after confirmation.',
      argsSchema: {
        publication_id: z.string().optional().describe('Optional publication UUID filter'),
      },
    },
    ({ publication_id }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Call get_my_permissions and list_articles (status="pending_review"${publication_id ? `, publication_id="${publication_id}"` : ''}). Summarize eligible articles and ask the user for explicit confirmation before calling publish_article or schedule_article.`,
          },
        },
      ],
    }),
  )

  return server
}
