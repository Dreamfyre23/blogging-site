'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Ban, Check, Copy, ExternalLink, HelpCircle, Plug, ShieldCheck } from 'lucide-react'
import { useToast } from '@/components/feedback/useToast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  listAuthorizedOAuthClients,
  revokeOAuthGrant,
  type AuthorizedOAuthGrant,
} from '@/features/developer/services/developerService'
import { ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'

interface RemoteMcpSectionProps {
  baseUrl: string
}

const TOOL_CATEGORIES = [
  'Articles (8)',
  'Media (3)',
  'Publications (4)',
  'SEO & Tags (3)',
  'Account (2)',
]

export function RemoteMcpSection({ baseUrl }: RemoteMcpSectionProps) {
  const { notify } = useToast()
  const [copied, setCopied] = useState(false)
  const [grants, setGrants] = useState<AuthorizedOAuthGrant[]>([])
  const [revokingId, setRevokingId] = useState<string | null>(null)

  const mcpUrl = `${baseUrl}/mcp`

  useEffect(() => {
    let cancelled = false
    listAuthorizedOAuthClients().then((rows) => {
      if (!cancelled) setGrants(rows)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleCopyUrl() {
    await navigator.clipboard.writeText(mcpUrl)
    setCopied(true)
    notify({ variant: 'success', title: 'Copied MCP endpoint URL' })
    window.setTimeout(() => setCopied(false), 1800)
  }

  async function handleRevokeGrant(grant: AuthorizedOAuthGrant) {
    setRevokingId(grant.id)
    const res = await revokeOAuthGrant(grant.id)
    setRevokingId(null)
    if (res.error) {
      notify({ variant: 'error', title: res.error })
      return
    }
    setGrants((prev) => prev.filter((g) => g.id !== grant.id))
    notify({ variant: 'success', title: `Disconnected ${grant.client_name}` })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Remote MCP Server</CardTitle>
          </div>
          <Badge variant="secondary">Streamable HTTP (stateless)</Badge>
        </div>
        <CardDescription>
          Connect external AI assistants (ChatGPT, Claude, Cursor, VS Code) over HTTPS using OAuth 2.1 + PKCE or a scoped personal API token.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              MCP Endpoint URL
            </p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="break-all font-mono text-xs text-foreground">{mcpUrl}</code>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-input bg-background px-2 text-[11px] font-medium hover:bg-muted cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Authentication
            </p>
            <p className="mt-1 text-xs font-medium text-foreground">
              OAuth 2.1 + PKCE S256 (Primary) · Bearer API Token (Optional)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Tool categories (20 tools):</span>
          {TOOL_CATEGORIES.map((cat) => (
            <Badge key={cat} variant="outline" className="text-[11px]">
              {cat}
            </Badge>
          ))}
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Requests are stateless over Streamable HTTP — active socket connections are not reported as fake persistent sessions. Every call enforces OAuth/token scopes, RLS, and publication roles.
          </span>
        </div>

        {grants.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-semibold text-foreground">
              Authorized OAuth 2.1 MCP Clients ({grants.length})
            </p>
            <div className="space-y-2">
              {grants.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-col gap-2 rounded-lg border border-border p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{g.client_name}</span>
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                        {g.token_prefix}••••
                      </code>
                    </div>
                    <p className="text-muted-foreground">
                      Scopes: {g.scopes.join(', ')} · Last used{' '}
                      {g.last_used_at ? formatDate(g.last_used_at) : 'never'}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={revokingId === g.id}
                    onClick={() => handleRevokeGrant(g)}
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke access
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.mcpDocs}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            MCP connection guide
          </Link>
          <Link
            href={`${ROUTES.mcpDocs}#troubleshooting`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-transparent px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Troubleshooting
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
