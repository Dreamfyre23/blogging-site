import { createArticleTools } from '@/features/webmcp/tools/article-tools'
import { createMediaTools } from '@/features/webmcp/tools/media-tools'
import { createPublicationTools } from '@/features/webmcp/tools/publication-tools'
import { createSeoTools } from '@/features/webmcp/tools/seo-tools'
import type { WebMCPToolContext, WebMCPToolDefinition } from '@/features/webmcp/types'

export function buildAllWebMCPTools(ctx: WebMCPToolContext): WebMCPToolDefinition[] {
  return [
    ...createArticleTools(ctx),
    ...createMediaTools(ctx),
    ...createPublicationTools(ctx),
    ...createSeoTools(ctx),
  ]
}

export const WEBMCP_TOOL_CATALOG = buildAllWebMCPTools({
  userId: '',
  confirm: async () => false,
  onToolInvoked: () => {},
}).map(({ execute: _execute, ...meta }) => {
  void _execute
  return meta
})
