'use client'

import Link from 'next/link'
import { Bot, CheckCircle2, ExternalLink, HelpCircle, ShieldAlert, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useWebMCPStatus } from '@/features/webmcp/webmcp-provider'
import { ROUTES } from '@/lib/routes'

export function WebMCPStatusCard() {
  const status = useWebMCPStatus()

  const headline = !status.supported
    ? { label: 'WebMCP unsupported', variant: 'outline' as const, icon: XCircle, tone: 'text-muted-foreground' }
    : !status.isAuthenticated
      ? { label: 'WebMCP supported · Sign in required', variant: 'warning' as const, icon: ShieldAlert, tone: 'text-amber-600' }
      : status.registered
        ? { label: 'Tools registered', variant: 'success' as const, icon: CheckCircle2, tone: 'text-emerald-600' }
        : { label: 'WebMCP supported', variant: 'secondary' as const, icon: Bot, tone: 'text-primary' }

  const Icon = headline.icon

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Browser AI Agent (WebMCP)</CardTitle>
          </div>
          <Badge variant={headline.variant} className="inline-flex items-center gap-1">
            <Icon className="h-3 w-3" aria-hidden="true" />
            {headline.label}
          </Badge>
        </div>
        <CardDescription>
          Experimental browser-native tool access via <code className="font-mono text-xs">document.modelContext</code>. Uses your active session — no API token required.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Browser support
            </p>
            <p className={`mt-1 text-xs font-semibold ${headline.tone}`}>
              {status.supported ? 'Supported' : 'Not detected'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Authentication
            </p>
            <p className="mt-1 text-xs font-semibold text-foreground">
              {status.isAuthenticated ? 'Signed in' : 'Signed out'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Registered tools
            </p>
            <p className="mt-1 text-xs font-semibold text-foreground">
              {status.registered ? `${status.toolCount} registered` : '0 registered'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Agent interaction
            </p>
            <p className="mt-1 text-xs font-semibold text-foreground">
              {status.interactionDetected
                ? `Detected (${status.lastToolName})`
                : 'None detected in session'}
            </p>
          </div>
        </div>

        {status.categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Categories:</span>
            {status.categories.map((cat) => (
              <Badge key={cat} variant="outline" className="capitalize">
                {cat}
              </Badge>
            ))}
          </div>
        )}

        {status.error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {status.error}
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          Tool registration means this page exposed structured tools to your browser. It does{' '}
          <strong className="text-foreground">not</strong> confirm an AI agent is actively connected unless an interaction is detected above.
        </p>

        <div className="flex flex-wrap gap-2">
          <Link
            href={ROUTES.aiAgentsDocs}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Connection guide
          </Link>
          <Link
            href={`${ROUTES.aiAgentsDocs}#troubleshooting`}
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
