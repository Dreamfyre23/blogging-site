export type WebhookEventType =
  | 'article.created'
  | 'article.updated'
  | 'article.published'
  | 'article.unpublished'
  | 'article.deleted'

export interface WebhookEventPayload {
  id: string
  type: WebhookEventType
  occurred_at: string
  data: {
    article_id?: string
    publication_id?: string | null
    status?: string
    canonical_path?: string
  }
}

/**
 * Architecture placeholder for future outbound webhook delivery.
 * No outbound network calls are dispatched in this phase.
 */
export async function emitWebhookEvent(_event: WebhookEventPayload): Promise<void> {
  void _event
}
