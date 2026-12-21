import type { JSONContent } from '@tiptap/core'
import {
  createArticleDraft,
  deleteArticleDraft,
  getArticleForEdit,
  updateArticleDraft,
} from '@/features/editor/services/articleEditorService'
import { EMPTY_TIPTAP_DOC, slugifyArticleTitle } from '@/features/editor/utils/slug'
import {
  canPublishDirectly,
  listManageableArticles,
  publishArticleNow,
  scheduleArticle,
  submitArticleForReview,
  unpublishArticle,
  validateBeforePublish,
} from '@/features/articles/services/publishingService'
import { getPublicationForMember } from '@/features/publications/services/publicationService'
import {
  asOptionalString,
  asStringArray,
  CREATE_ARTICLE_SCHEMA,
  DELETE_ARTICLE_SCHEMA,
  GET_ARTICLE_SCHEMA,
  isValidHttpUrl,
  isValidSlug,
  isValidUuid,
  LIST_ARTICLES_SCHEMA,
  PUBLISH_ARTICLE_SCHEMA,
  SCHEDULE_ARTICLE_SCHEMA,
  UNPUBLISH_ARTICLE_SCHEMA,
  UPDATE_ARTICLE_SCHEMA,
} from '@/features/webmcp/schemas/tool-schemas'
import { requireAuthenticatedSessionUserId } from '@/features/webmcp/services/webmcp-api'
import {
  errResult,
  okResult,
  type WebMCPToolContext,
  type WebMCPToolDefinition,
} from '@/features/webmcp/types'
import type { ArticleStatus, ArticleVisibility } from '@/types/database.types'

function buildDocFromInput(input: Record<string, unknown>): JSONContent {
  if (input.content && typeof input.content === 'object' && !Array.isArray(input.content)) {
    const doc = input.content as JSONContent
    if (doc.type === 'doc') return doc
  }
  const plain = asOptionalString(input.content_markdown_text)
  if (plain) {
    return {
      type: 'doc',
      content: plain
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
    }
  }
  return EMPTY_TIPTAP_DOC
}

export function createArticleTools(ctx: WebMCPToolContext): WebMCPToolDefinition[] {
  return [
    {
      name: 'list_articles',
      description: 'List articles accessible to the signed-in user with optional status, publication, search, and pagination filters.',
      category: 'articles',
      requiredPermissions: 'Authenticated user (own articles or editor/admin/owner in publications).',
      exampleInput: { status: 'draft', page: 1, page_size: 10 },
      expectedResult: 'Paginated list of accessible article summaries and total count.',
      inputSchema: LIST_ARTICLES_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute(input) {
        ctx.onToolInvoked('list_articles')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in to list articles.')

        const status = (asOptionalString(input.status) as ArticleStatus | 'all' | undefined) ?? 'all'
        const pubId = asOptionalString(input.publication_id)
        if (pubId && !isValidUuid(pubId)) {
          return errResult('VALIDATION_ERROR', 'publication_id must be a valid UUID.')
        }

        const page = typeof input.page === 'number' && input.page > 0 ? Math.floor(input.page) : 1
        const pageSize =
          typeof input.page_size === 'number' && input.page_size > 0
            ? Math.min(50, Math.floor(input.page_size))
            : 20

        const res = await listManageableArticles({
          includeEditablePublications: true,
          status,
          search: asOptionalString(input.search),
          page,
          pageSize,
        })
        if (res.error) return errResult('QUERY_FAILED', res.error)

        const items = pubId ? res.items.filter((a) => a.publication_id === pubId) : res.items
        return okResult({
          articles: items,
          page,
          page_size: pageSize,
          total_count: pubId ? items.length : res.totalCount,
        })
      },
    },
    {
      name: 'get_article',
      description: 'Retrieve full details and Tiptap JSON content of an accessible article by its UUID.',
      category: 'articles',
      requiredPermissions: 'Authenticated author or publication owner/admin/editor.',
      exampleInput: { article_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Article draft/published object including title, slug, content, tags, SEO fields, and status.',
      inputSchema: GET_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute(input) {
        ctx.onToolInvoked('get_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const res = await getArticleForEdit(input.article_id)
        if (res.error) return errResult('FORBIDDEN', res.error)
        if (res.notFound || !res.draft) return errResult('NOT_FOUND', 'Article not found or inaccessible.')
        return okResult(res.draft)
      },
    },
    {
      name: 'create_article',
      description: 'Create a new article (defaults to draft). Supports Tiptap JSON content, publication, category, tags, visibility, and SEO metadata.',
      category: 'articles',
      requiredPermissions: 'Authenticated user (publication member if publication_id is set).',
      exampleInput: {
        title: 'Understanding WebMCP Security',
        excerpt: 'How browser-native tools reuse existing auth and RLS.',
        tags: ['webmcp', 'security'],
        visibility: 'public',
      },
      expectedResult: 'Newly created draft ID, slug, and status.',
      inputSchema: CREATE_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: false },
      async execute(input) {
        ctx.onToolInvoked('create_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in to create articles.')

        const title = asOptionalString(input.title)
        if (!title || title.length > 200) {
          return errResult('VALIDATION_ERROR', 'Title must be between 1 and 200 characters.')
        }

        const pubId = input.publication_id === null ? null : asOptionalString(input.publication_id) ?? null
        if (pubId && !isValidUuid(pubId)) {
          return errResult('VALIDATION_ERROR', 'publication_id must be a valid UUID or null.')
        }

        const catId = input.category_id === null ? null : asOptionalString(input.category_id) ?? null
        if (catId && !isValidUuid(catId)) {
          return errResult('VALIDATION_ERROR', 'category_id must be a valid UUID or null.')
        }

        const coverUrl = asOptionalString(input.cover_image_url) ?? null
        if (coverUrl && !isValidHttpUrl(coverUrl)) {
          return errResult('VALIDATION_ERROR', 'cover_image_url must start with http:// or https://.')
        }

        const canonicalUrl = asOptionalString(input.canonical_url) ?? ''
        if (canonicalUrl && !isValidHttpUrl(canonicalUrl)) {
          return errResult('VALIDATION_ERROR', 'canonical_url must start with http:// or https://.')
        }

        const rawSlug = asOptionalString(input.slug)
        const slug = rawSlug && isValidSlug(rawSlug) ? rawSlug.toLowerCase() : slugifyArticleTitle(title)
        const visibility: ArticleVisibility =
          input.visibility === 'unlisted' ? 'unlisted' : 'public'
        const requestedStatus = input.status === 'pending_review' ? 'pending_review' : 'draft'

        const created = await createArticleDraft({
          title,
          slug,
          excerpt: asOptionalString(input.excerpt) ?? '',
          content: buildDocFromInput(input),
          coverImageUrl: coverUrl,
          publicationId: pubId,
          categoryId: pubId ? catId : null,
          visibility,
          tags: asStringArray(input.tags) ?? [],
          seoTitle: asOptionalString(input.seo_title) ?? '',
          seoDescription: asOptionalString(input.seo_description) ?? '',
          canonicalUrl,
        })

        if (created.error || !created.id) {
          return errResult('CREATE_FAILED', created.error || 'Unable to create article.')
        }

        let finalStatus: string = 'draft'
        if (requestedStatus === 'pending_review') {
          const submitted = await submitArticleForReview(created.id)
          if (!submitted.error) finalStatus = 'pending_review'
        }

        return okResult(
          {
            id: created.id,
            slug: created.slug,
            status: finalStatus,
            updated_at: created.updatedAt,
            warning: created.warning,
          },
          'Article created successfully.',
        )
      },
    },
    {
      name: 'update_article',
      description: 'Update an existing article’s content, title, slug, excerpt, tags, publication, category, or metadata.',
      category: 'articles',
      requiredPermissions: 'Author of the article or publication owner/admin/editor.',
      exampleInput: {
        article_id: '00000000-0000-0000-0000-000000000000',
        title: 'Updated Article Title',
      },
      expectedResult: 'Updated article timestamp and any non-blocking warnings.',
      inputSchema: UPDATE_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: false },
      async execute(input) {
        ctx.onToolInvoked('update_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const existingRes = await getArticleForEdit(input.article_id)
        if (existingRes.error) return errResult('FORBIDDEN', existingRes.error)
        if (!existingRes.draft) return errResult('NOT_FOUND', 'Article not found.')
        const current = existingRes.draft

        const nextCover =
          input.cover_image_url === null
            ? null
            : asOptionalString(input.cover_image_url) ?? current.coverImageUrl
        if (nextCover && !isValidHttpUrl(nextCover)) {
          return errResult('VALIDATION_ERROR', 'cover_image_url must start with http:// or https://.')
        }

        const nextPubId =
          input.publication_id === null
            ? null
            : asOptionalString(input.publication_id) ?? current.publicationId
        if (nextPubId && !isValidUuid(nextPubId)) {
          return errResult('VALIDATION_ERROR', 'publication_id must be a valid UUID or null.')
        }

        const nextCatId =
          input.category_id === null
            ? null
            : asOptionalString(input.category_id) ?? (nextPubId === current.publicationId ? current.categoryId : null)
        if (nextCatId && !isValidUuid(nextCatId)) {
          return errResult('VALIDATION_ERROR', 'category_id must be a valid UUID or null.')
        }

        const nextCanonical =
          'canonical_url' in input
            ? asOptionalString(input.canonical_url) ?? ''
            : current.canonicalUrl
        if (nextCanonical && !isValidHttpUrl(nextCanonical)) {
          return errResult('VALIDATION_ERROR', 'canonical_url must start with http:// or https://.')
        }

        const res = await updateArticleDraft(current.id!, {
          title: asOptionalString(input.title) ?? current.title,
          slug: asOptionalString(input.slug) ?? current.slug,
          excerpt: 'excerpt' in input ? asOptionalString(input.excerpt) ?? '' : current.excerpt,
          content:
            input.content && typeof input.content === 'object' && !Array.isArray(input.content)
              ? (input.content as JSONContent)
              : current.content,
          coverImageUrl: nextCover,
          publicationId: nextPubId,
          categoryId: nextPubId ? nextCatId : null,
          visibility:
            input.visibility === 'unlisted' || input.visibility === 'public'
              ? input.visibility
              : current.visibility,
          tags: asStringArray(input.tags) ?? current.tags,
          seoTitle: 'seo_title' in input ? asOptionalString(input.seo_title) ?? '' : current.seoTitle,
          seoDescription:
            'seo_description' in input
              ? asOptionalString(input.seo_description) ?? ''
              : current.seoDescription,
          canonicalUrl: nextCanonical,
        })

        if (res.error) return errResult('UPDATE_FAILED', res.error)
        return okResult(
          { article_id: current.id, updated_at: res.updatedAt, warning: res.warning },
          'Article updated.',
        )
      },
    },
    {
      name: 'delete_article',
      description: 'Permanently delete an article. Requires explicit user confirmation in the app UI.',
      category: 'articles',
      requiredPermissions: 'Author (own draft or author role) or publication owner/admin/editor.',
      exampleInput: { article_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Confirmation that the article was deleted, or USER_CANCELLED.',
      inputSchema: DELETE_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: false, consequentialHint: true },
      async execute(input, execCtx) {
        ctx.onToolInvoked('delete_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const existing = await getArticleForEdit(input.article_id)
        if (existing.error) return errResult('FORBIDDEN', existing.error)
        if (!existing.draft) return errResult('NOT_FOUND', 'Article not found.')

        const confirmed = await ctx.confirm({
          title: 'Confirm article deletion',
          description: `An AI agent requested to permanently delete "${existing.draft.title}". This action cannot be undone.`,
          confirmLabel: 'Delete article',
          destructive: true,
          signal: execCtx?.signal,
        })

        if (!confirmed) {
          return errResult('USER_CANCELLED', 'Article deletion was cancelled by the user.')
        }

        const res = await deleteArticleDraft(input.article_id)
        if (res.error) return errResult('DELETE_FAILED', res.error)
        return okResult({ deleted: true, article_id: input.article_id }, 'Article deleted.')
      },
    },
    {
      name: 'publish_article',
      description: 'Publish an existing article using the platform publishing workflow. Requires explicit user confirmation.',
      category: 'articles',
      requiredPermissions: 'Author (independent or author role) or publication owner/admin/editor. Contributors cannot publish.',
      exampleInput: { article_id: '00000000-0000-0000-0000-000000000000', visibility: 'public' },
      expectedResult: 'Published status and published_at timestamp.',
      inputSchema: PUBLISH_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: false, consequentialHint: true },
      async execute(input, execCtx) {
        ctx.onToolInvoked('publish_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const existing = await getArticleForEdit(input.article_id)
        if (existing.error) return errResult('FORBIDDEN', existing.error)
        if (!existing.draft) return errResult('NOT_FOUND', 'Article not found.')
        const draft = existing.draft

        if (draft.publicationId) {
          const pubRes = await getPublicationForMember(draft.publicationId, userId)
          if (!canPublishDirectly(draft.publicationId, pubRes.item?.role ?? null)) {
            return errResult('FORBIDDEN', 'Contributors cannot publish articles independently. Submit for review instead.')
          }
        }

        const visibility: ArticleVisibility =
          input.visibility === 'unlisted' ? 'unlisted' : draft.visibility
        const validationErr = validateBeforePublish({
          title: draft.title,
          slug: draft.slug,
          content: draft.content,
          visibility,
        })
        if (validationErr) return errResult('VALIDATION_ERROR', validationErr)

        const confirmed = await ctx.confirm({
          title: 'Confirm article publication',
          description: `Publish "${draft.title}" with visibility "${visibility}"?`,
          confirmLabel: 'Publish now',
          signal: execCtx?.signal,
        })
        if (!confirmed) {
          return errResult('USER_CANCELLED', 'Publishing was cancelled by the user.')
        }

        const res = await publishArticleNow(input.article_id, visibility)
        if (res.error) return errResult('PUBLISH_FAILED', res.error)
        return okResult({
          article_id: input.article_id,
          status: 'published',
          visibility,
          published_at: res.publishedAt,
        })
      },
    },
    {
      name: 'unpublish_article',
      description: 'Unpublish an article back to draft. Requires explicit user confirmation.',
      category: 'articles',
      requiredPermissions: 'Author (independent or author role) or publication owner/admin/editor.',
      exampleInput: { article_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Article reverted to draft status.',
      inputSchema: UNPUBLISH_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: false, consequentialHint: true },
      async execute(input, execCtx) {
        ctx.onToolInvoked('unpublish_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const existing = await getArticleForEdit(input.article_id)
        if (existing.error) return errResult('FORBIDDEN', existing.error)
        if (!existing.draft) return errResult('NOT_FOUND', 'Article not found.')

        const confirmed = await ctx.confirm({
          title: 'Confirm unpublish',
          description: `Unpublish "${existing.draft.title}" and return it to draft status? It will no longer appear publicly.`,
          confirmLabel: 'Unpublish',
          destructive: true,
          signal: execCtx?.signal,
        })
        if (!confirmed) {
          return errResult('USER_CANCELLED', 'Unpublish was cancelled by the user.')
        }

        const res = await unpublishArticle(input.article_id)
        if (res.error) return errResult('UNPUBLISH_FAILED', res.error)
        return okResult({ article_id: input.article_id, status: 'draft' })
      },
    },
    {
      name: 'schedule_article',
      description: 'Schedule an article for future automatic publication via pg_cron. Validates timestamp and asks for confirmation.',
      category: 'articles',
      requiredPermissions: 'Author (independent or author role) or publication owner/admin/editor.',
      exampleInput: {
        article_id: '00000000-0000-0000-0000-000000000000',
        scheduled_at: '2027-01-15T09:00:00Z',
        visibility: 'public',
      },
      expectedResult: 'Article set to scheduled status with scheduled_at timestamp.',
      inputSchema: SCHEDULE_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: false, consequentialHint: true },
      async execute(input, execCtx) {
        ctx.onToolInvoked('schedule_article')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }
        const scheduledAt = asOptionalString(input.scheduled_at)
        if (!scheduledAt) {
          return errResult('VALIDATION_ERROR', 'scheduled_at ISO timestamp is required.')
        }

        const existing = await getArticleForEdit(input.article_id)
        if (existing.error) return errResult('FORBIDDEN', existing.error)
        if (!existing.draft) return errResult('NOT_FOUND', 'Article not found.')
        const draft = existing.draft

        if (draft.publicationId) {
          const pubRes = await getPublicationForMember(draft.publicationId, userId)
          if (!canPublishDirectly(draft.publicationId, pubRes.item?.role ?? null)) {
            return errResult('FORBIDDEN', 'Contributors cannot schedule publication independently.')
          }
        }

        const visibility: ArticleVisibility =
          input.visibility === 'unlisted' ? 'unlisted' : draft.visibility
        const validationErr = validateBeforePublish({
          title: draft.title,
          slug: draft.slug,
          content: draft.content,
          visibility,
          scheduledAt,
        })
        if (validationErr) return errResult('VALIDATION_ERROR', validationErr)

        const iso = new Date(scheduledAt).toISOString()
        const confirmed = await ctx.confirm({
          title: 'Confirm scheduled publication',
          description: `Schedule "${draft.title}" to publish on ${new Date(iso).toLocaleString()} (${visibility})?`,
          confirmLabel: 'Schedule article',
          signal: execCtx?.signal,
        })
        if (!confirmed) {
          return errResult('USER_CANCELLED', 'Scheduling was cancelled by the user.')
        }

        const res = await scheduleArticle(input.article_id, iso, visibility)
        if (res.error) return errResult('SCHEDULE_FAILED', res.error)
        return okResult({
          article_id: input.article_id,
          status: 'scheduled',
          scheduled_at: iso,
          visibility,
        })
      },
    },
  ]
}
