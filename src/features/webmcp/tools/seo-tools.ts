import { getArticleForEdit, updateArticleDraft } from '@/features/editor/services/articleEditorService'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import {
  asOptionalString,
  asStringArray,
  EMPTY_SCHEMA,
  GET_ARTICLE_SCHEMA,
  isValidHttpUrl,
  isValidUuid,
  UPDATE_SEO_SCHEMA,
} from '@/features/webmcp/schemas/tool-schemas'
import { requireAuthenticatedSessionUserId } from '@/features/webmcp/services/webmcp-api'
import {
  errResult,
  okResult,
  type WebMCPToolContext,
  type WebMCPToolDefinition,
} from '@/features/webmcp/types'

export function createSeoTools(ctx: WebMCPToolContext): WebMCPToolDefinition[] {
  return [
    {
      name: 'get_article_seo_settings',
      description: 'Read SEO title, SEO description, canonical URL, visibility, tags, and category for an accessible article.',
      category: 'seo',
      requiredPermissions: 'Author or publication owner/admin/editor.',
      exampleInput: { article_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Structured SEO metadata object for the article.',
      inputSchema: GET_ARTICLE_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute(input) {
        ctx.onToolInvoked('get_article_seo_settings')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const res = await getArticleForEdit(input.article_id)
        if (res.error) return errResult('FORBIDDEN', res.error)
        if (!res.draft) return errResult('NOT_FOUND', 'Article not found.')

        return okResult({
          article_id: res.draft.id,
          seo_title: res.draft.seoTitle,
          seo_description: res.draft.seoDescription,
          canonical_url: res.draft.canonicalUrl,
          visibility: res.draft.visibility,
          tags: res.draft.tags,
          category_id: res.draft.categoryId,
        })
      },
    },
    {
      name: 'update_article_seo',
      description: 'Update SEO title, SEO description, canonical URL, visibility, tags, and/or category for an article.',
      category: 'seo',
      requiredPermissions: 'Author or publication owner/admin/editor.',
      exampleInput: {
        article_id: '00000000-0000-0000-0000-000000000000',
        seo_title: 'WebMCP Security Guide',
        seo_description: 'Learn how browser agents authenticate securely via WebMCP.',
        tags: ['webmcp', 'seo'],
      },
      expectedResult: 'Updated SEO metadata confirmation.',
      inputSchema: UPDATE_SEO_SCHEMA,
      annotations: { readOnlyHint: false },
      async execute(input) {
        ctx.onToolInvoked('update_article_seo')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.article_id)) {
          return errResult('VALIDATION_ERROR', 'article_id must be a valid UUID.')
        }

        const existing = await getArticleForEdit(input.article_id)
        if (existing.error) return errResult('FORBIDDEN', existing.error)
        if (!existing.draft) return errResult('NOT_FOUND', 'Article not found.')
        const d = existing.draft

        const canonicalUrl =
          'canonical_url' in input ? asOptionalString(input.canonical_url) ?? '' : d.canonicalUrl
        if (canonicalUrl && !isValidHttpUrl(canonicalUrl)) {
          return errResult('VALIDATION_ERROR', 'canonical_url must start with http:// or https://.')
        }

        const catId =
          input.category_id === null
            ? null
            : asOptionalString(input.category_id) ?? d.categoryId
        if (catId && !isValidUuid(catId)) {
          return errResult('VALIDATION_ERROR', 'category_id must be a valid UUID or null.')
        }

        const nextSeoTitle = 'seo_title' in input ? asOptionalString(input.seo_title) ?? '' : d.seoTitle
        const nextSeoDesc =
          'seo_description' in input
            ? asOptionalString(input.seo_description) ?? ''
            : d.seoDescription
        const nextVisibility =
          input.visibility === 'unlisted' || input.visibility === 'public'
            ? input.visibility
            : d.visibility
        const nextTags = asStringArray(input.tags) ?? d.tags

        const res = await updateArticleDraft(input.article_id, {
          title: d.title,
          slug: d.slug,
          excerpt: d.excerpt,
          content: d.content,
          coverImageUrl: d.coverImageUrl,
          publicationId: d.publicationId,
          categoryId: d.publicationId ? catId : null,
          visibility: nextVisibility,
          tags: nextTags,
          seoTitle: nextSeoTitle.slice(0, 160),
          seoDescription: nextSeoDesc.slice(0, 320),
          canonicalUrl,
        })
        if (res.error) return errResult('UPDATE_FAILED', res.error)

        return okResult({
          article_id: input.article_id,
          seo_title: nextSeoTitle.slice(0, 160),
          seo_description: nextSeoDesc.slice(0, 320),
          canonical_url: canonicalUrl,
          visibility: nextVisibility,
          tags: nextTags,
          category_id: d.publicationId ? catId : null,
          warning: res.warning,
        })
      },
    },
    {
      name: 'list_article_tags',
      description: 'List existing normalized tags available on the platform.',
      category: 'seo',
      requiredPermissions: 'Authenticated user.',
      exampleInput: {},
      expectedResult: 'Array of tag IDs, names, and slugs.',
      inputSchema: EMPTY_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute() {
        ctx.onToolInvoked('list_article_tags')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isSupabaseConfigured || !supabase) {
          return errResult('CONFIGURATION_ERROR', 'Supabase is not configured.')
        }

        const { data, error } = await supabase
          .from('tags')
          .select('id, name, slug')
          .order('name', { ascending: true })
          .limit(100)

        if (error) return errResult('QUERY_FAILED', 'Unable to load tags.')
        return okResult({ tags: data ?? [] })
      },
    },
  ]
}
