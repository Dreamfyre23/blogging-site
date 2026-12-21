'use client'

import { BookOpen, ExternalLink, KeyRound, ShieldCheck, Terminal, Webhook } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { API_RATE_LIMITS, PUBLIC_CLIENT_APP_KEY } from '@/lib/api/constants'
import { RemoteMcpSection } from '@/features/developer/components/RemoteMcpSection'
import { WebMCPStatusCard } from '@/features/webmcp/components/WebMCPStatusCard'

interface DeveloperOverviewTabProps {
  baseUrl: string
  onNavigateTab: (tab: 'tokens' | 'docs' | 'usage' | 'playground') => void
}

const PLANNED_EVENTS = [
  'article.created',
  'article.updated',
  'article.published',
  'article.unpublished',
  'article.deleted',
]

export function DeveloperOverviewTab({ baseUrl, onNavigateTab }: DeveloperOverviewTabProps) {
  return (
    <div className="space-y-6">
      <RemoteMcpSection baseUrl={baseUrl} />
      <WebMCPStatusCard />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle>REST API v1</CardTitle>
            </div>
            <Badge variant="success">Active</Badge>
          </div>
          <CardDescription>
            Automate article drafting, scheduling, publishing, media uploads, and publication discovery from CI pipelines, scripts, and AI agents.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Base URL
              </p>
              <code className="mt-1 block break-all font-mono text-xs text-foreground">
                {baseUrl}/api/v1
              </code>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Rate Limits
              </p>
              <p className="mt-1 text-xs font-medium text-foreground">
                {API_RATE_LIMITS.perTokenPerMinute} req/min per token · {API_RATE_LIMITS.perUserPerMinute} req/min per user
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-4 font-mono text-xs text-foreground">
            <p className="text-muted-foreground"># Quick start — create a draft article</p>
            <pre className="mt-1.5 whitespace-pre-wrap">{`curl -X POST ${baseUrl}/api/v1/articles \\
  -H "Authorization: Bearer bp_live_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: draft-$(date +%s)" \\
  -d '{"title":"Hello from the API","excerpt":"Published via REST v1"}'`}</pre>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onNavigateTab('tokens')}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Create API token
            </Button>
            <Button variant="outline" size="sm" onClick={() => onNavigateTab('playground')}>
              Open Playground
            </Button>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              OpenAPI 3.1 JSON
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Authentication model</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              All protected endpoints require a personal access token in the{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                Authorization: Bearer bp_live_...
              </code>{' '}
              header. Only SHA-256 hashes are stored in PostgreSQL; tokens are shown once on creation.
            </p>
            <p>
              Optional non-secret client identifier header:{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                X-App-Key: {PUBLIC_CLIENT_APP_KEY}
              </code>
              . This only identifies your client in request logs and <strong>never</strong> grants authorization or replaces user tokens.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Webhook className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Webhooks (architecture ready)</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Outbound webhook delivery is planned for a future release. Event hooks are reserved for:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PLANNED_EVENTS.map((evt) => (
                <Badge key={evt} variant="outline" className="font-mono text-[11px]">
                  {evt}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
