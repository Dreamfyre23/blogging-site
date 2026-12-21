import { getPublicationCategories } from '@/features/articles/services/publishingService'
import {
  getMyPublications,
  getPublicationForMember,
  getPublicationMembers,
} from '@/features/publications/services/publicationService'
import {
  EMPTY_SCHEMA,
  GET_PUBLICATION_SCHEMA,
  isValidUuid,
} from '@/features/webmcp/schemas/tool-schemas'
import { requireAuthenticatedSessionUserId } from '@/features/webmcp/services/webmcp-api'
import {
  errResult,
  okResult,
  type WebMCPToolContext,
  type WebMCPToolDefinition,
} from '@/features/webmcp/types'

export function createPublicationTools(ctx: WebMCPToolContext): WebMCPToolDefinition[] {
  return [
    {
      name: 'list_publications',
      description: 'List publications the signed-in user belongs to along with their assigned role.',
      category: 'publications',
      requiredPermissions: 'Authenticated user.',
      exampleInput: {},
      expectedResult: 'Array of publications with role and join date.',
      inputSchema: EMPTY_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute() {
        ctx.onToolInvoked('list_publications')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')

        const res = await getMyPublications(userId)
        if (res.error) return errResult('QUERY_FAILED', res.error)
        return okResult({ publications: res.items })
      },
    },
    {
      name: 'get_publication',
      description: 'Get details of a publication the signed-in user is a member of.',
      category: 'publications',
      requiredPermissions: 'Publication member.',
      exampleInput: { publication_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Publication metadata and the user’s assigned role.',
      inputSchema: GET_PUBLICATION_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute(input) {
        ctx.onToolInvoked('get_publication')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.publication_id)) {
          return errResult('VALIDATION_ERROR', 'publication_id must be a valid UUID.')
        }

        const res = await getPublicationForMember(input.publication_id, userId)
        if (res.error) return errResult('QUERY_FAILED', res.error)
        if (res.notFound || !res.item) {
          return errResult('FORBIDDEN', 'Publication not found or you are not a member.')
        }
        return okResult(res.item)
      },
    },
    {
      name: 'list_publication_categories',
      description: 'List categories belonging to a publication.',
      category: 'publications',
      requiredPermissions: 'Publication member.',
      exampleInput: { publication_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Array of category IDs, names, and slugs.',
      inputSchema: GET_PUBLICATION_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute(input) {
        ctx.onToolInvoked('list_publication_categories')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.publication_id)) {
          return errResult('VALIDATION_ERROR', 'publication_id must be a valid UUID.')
        }

        const membership = await getPublicationForMember(input.publication_id, userId)
        if (membership.notFound || !membership.item) {
          return errResult('FORBIDDEN', 'You must be a member of this publication.')
        }

        const categories = await getPublicationCategories(input.publication_id)
        return okResult({ categories })
      },
    },
    {
      name: 'list_publication_members',
      description: 'List public team profiles and roles for a publication the signed-in user belongs to. Never exposes emails or private account data.',
      category: 'publications',
      requiredPermissions: 'Publication member (RLS enforced).',
      exampleInput: { publication_id: '00000000-0000-0000-0000-000000000000' },
      expectedResult: 'Array of members with role and public profile fields only.',
      inputSchema: GET_PUBLICATION_SCHEMA,
      annotations: { readOnlyHint: true },
      async execute(input) {
        ctx.onToolInvoked('list_publication_members')
        const userId = await requireAuthenticatedSessionUserId()
        if (!userId) return errResult('UNAUTHORIZED', 'You must be signed in.')
        if (!isValidUuid(input.publication_id)) {
          return errResult('VALIDATION_ERROR', 'publication_id must be a valid UUID.')
        }

        const membership = await getPublicationForMember(input.publication_id, userId)
        if (membership.notFound || !membership.item) {
          return errResult('FORBIDDEN', 'You must be a member of this publication.')
        }

        const res = await getPublicationMembers(input.publication_id)
        if (res.error) return errResult('QUERY_FAILED', res.error)
        return okResult({
          members: res.members.map((m) => ({
            role: m.role,
            joined_at: m.joinedAt,
            username: m.profile.username,
            display_name: m.profile.display_name,
            avatar_url: m.profile.avatar_url,
          })),
        })
      },
    },
  ]
}
