import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  Plug,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { API_RATE_LIMITS } from '@/lib/api/constants'
import {
  MCP_PROMPTS_CATALOG,
  MCP_RESOURCES_CATALOG,
  MCP_TOOLS_CATALOG,
} from '@/lib/mcp/catalog'
import { absoluteUrl } from '@/lib/site'
import { ROUTES } from '@/lib/routes'

export const metadata: Metadata = {
  title: 'Connect Your AI Agent to Blogging Platform',
  description:
    'Connect ChatGPT, Claude, Cursor, VS Code, or any remote Streamable HTTP MCP client to Blogging Platform using OAuth 2.1 or scoped API tokens.',
  alternates: { canonical: absoluteUrl('/developers/mcp') },
}

const EXAMPLE_PROMPTS = [
  'Create a draft about AI security.',
  'List my latest articles.',
  'Update my existing article.',
  'Upload this image and use it as the cover image.',
  'Create an article under my Technology publication.',
  'Add SEO metadata to my draft.',
  'Schedule an article for tomorrow.',
  'Publish my approved article.',
]

const CATEGORIES = [
  { key: 'articles', label: 'Article Management' },
  { key: 'engagement', label: 'Reader Engagement' },
  { key: 'media', label: 'Media Management' },
  { key: 'publications', label: 'Publication Management' },
  { key: 'seo', label: 'SEO & Tags Management' },
  { key: 'account', label: 'Account & Permissions' },
] as const

export default function McpDocsPage() {
  const mcpEndpoint = absoluteUrl('/mcp')
  const prmEndpoint = absoluteUrl('/.well-known/oauth-protected-resource')
  const asEndpoint = absoluteUrl('/.well-known/oauth-authorization-server')

  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="space-y-4 border-b border-border pb-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default" className="inline-flex items-center gap-1">
            <Plug className="h-3 w-3" aria-hidden="true" />
            Remote MCP
          </Badge>
          <Badge variant="outline">Streamable HTTP</Badge>
          <Badge variant="secondary">OAuth 2.1 + PKCE</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Connect Your AI Agent to Blogging Platform
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground">
          The Blogging Platform <strong className="text-foreground">Model Context Protocol (MCP)</strong>{' '}
          server lets external AI assistants draft articles, inspect publications, manage SEO metadata,
          upload images, and publish or schedule posts on your behalf using standard Streamable HTTP
          and OAuth 2.1 authorization.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href={ROUTES.dashboardDeveloper}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Developer Portal & Revocation
          </Link>
          <Link
            href={ROUTES.aiAgentsDocs}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            Browser WebMCP Guide
          </Link>
        </div>
      </header>

      {/* Connection Information */}
      <section id="connection" aria-labelledby="conn-heading" className="space-y-4">
        <h2 id="conn-heading" className="text-2xl font-semibold tracking-tight">
          Connection Information
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Server & transport</CardTitle>
              <CardDescription>Remote Streamable HTTP endpoint</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <p className="font-medium text-muted-foreground">MCP Server URL</p>
                <code className="mt-1 block break-all rounded bg-muted px-2.5 py-1.5 font-mono text-foreground">
                  {mcpEndpoint}
                </code>
              </div>
              <div>
                <p className="font-medium text-muted-foreground">Transport protocol</p>
                <p className="mt-0.5 text-foreground">
                  Streamable HTTP (stateless JSON/SSE over <code className="font-mono">/mcp</code>; legacy HTTP+SSE is not used).
                </p>
              </div>
              <div>
                <p className="font-medium text-muted-foreground">Rate limits</p>
                <p className="mt-0.5 text-foreground">
                  {API_RATE_LIMITS.perTokenPerMinute} req/min per token · {API_RATE_LIMITS.perUserPerMinute} req/min per account.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Authentication requirements</CardTitle>
              <CardDescription>OAuth 2.1 primary · API tokens optional</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <p>
                <strong className="text-foreground">OAuth 2.1 (Recommended):</strong> Supports RFC
                9728 Protected Resource Metadata (<code className="font-mono">{prmEndpoint}</code>),
                RFC 8414 Server Metadata (<code className="font-mono">{asEndpoint}</code>), PKCE{' '}
                <code className="font-mono">S256</code>, and Dynamic Client Registration.
              </p>
              <p>
                <strong className="text-foreground">Personal API Tokens (Optional):</strong> Clients
                without OAuth 2.1 support can pass{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
                  Authorization: Bearer bp_live_...
                </code>{' '}
                created in <Link href={ROUTES.dashboardDeveloper} className="text-primary underline">Developer Portal</Link>.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Client-Specific Instructions */}
      <section id="clients" aria-labelledby="clients-heading" className="space-y-4">
        <h2 id="clients-heading" className="text-2xl font-semibold tracking-tight">
          Client Setup Instructions
        </h2>
        <p className="text-sm text-muted-foreground">
          Cloud-hosted AI services (like ChatGPT and Claude web) require a publicly reachable HTTPS
          URL — <code className="font-mono text-xs">http://localhost:3000/mcp</code> works only
          with local desktop/IDE clients or a secure HTTPS tunnel.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">ChatGPT (Custom MCP Connector)</CardTitle>
              <CardDescription>Supports OAuth 2.1 + PKCE over HTTPS</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>Ensure Blogging Platform is deployed at a public <code className="font-mono">https://</code> domain.</li>
                <li>Open ChatGPT → <strong>Settings / Workspace Apps → Add custom connector / MCP server</strong>.</li>
                <li>Enter the MCP server URL: <code className="font-mono text-foreground">{mcpEndpoint}</code>.</li>
                <li>Complete the OAuth 2.1 consent prompt in your browser to grant scopes.</li>
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Claude / Claude Desktop</CardTitle>
              <CardDescription>Custom Connectors UI or Bearer header</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>
                In Claude Desktop / Web: open <strong>Settings → Connectors → Add custom connector</strong>{' '}
                and enter <code className="font-mono text-foreground">{mcpEndpoint}</code> (uses OAuth 2.1 automatically over HTTPS).
              </p>
              <p>For local config or static token clients:</p>
              <pre className="overflow-x-auto rounded border border-border bg-muted/40 p-2.5 font-mono text-[11px] text-foreground">
{`{
  "mcpServers": {
    "blogging-platform": {
      "url": "${mcpEndpoint}"
    }
  }
}`}
              </pre>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cursor</CardTitle>
              <CardDescription><code>~/.cursor/mcp.json</code> or <code>.cursor/mcp.json</code></CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>Use OAuth 2.1 directly or include an optional personal API token header:</p>
              <pre className="overflow-x-auto rounded border border-border bg-muted/40 p-2.5 font-mono text-[11px] text-foreground">
{`{
  "mcpServers": {
    "blogging-platform": {
      "url": "${mcpEndpoint}",
      "headers": {
        "Authorization": "Bearer bp_live_YOUR_TOKEN"
      }
    }
  }
}`}
              </pre>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">VS Code (GitHub Copilot MCP)</CardTitle>
              <CardDescription><code>.vscode/mcp.json</code> or Command Palette</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>Run <strong>MCP: Add Server → HTTP</strong> or add to <code className="font-mono">.vscode/mcp.json</code>:</p>
              <pre className="overflow-x-auto rounded border border-border bg-muted/40 p-2.5 font-mono text-[11px] text-foreground">
{`{
  "servers": {
    "blogging-platform": {
      "type": "http",
      "url": "${mcpEndpoint}"
    }
  }
}`}
              </pre>
            </CardContent>
          </Card>
        </div>

        <Card className="p-4">
          <p className="text-xs text-muted-foreground">
            <strong className="text-foreground">MCP Inspector & other Streamable HTTP clients:</strong>{' '}
            Launch <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">npx @modelcontextprotocol/inspector</code>,
            choose transport <strong>Streamable HTTP</strong>, enter <code className="font-mono text-foreground">{mcpEndpoint}</code>,
            and either run the built-in OAuth 2.1 flow or supply a Bearer token header.
          </p>
        </Card>
      </section>

      {/* Available Tools */}
      <section id="tools" aria-labelledby="tools-heading" className="space-y-6">
        <div className="space-y-1">
          <h2 id="tools-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Wrench className="h-5 w-5 text-primary" aria-hidden="true" />
            Available Tools ({MCP_TOOLS_CATALOG.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            Also exposed via {MCP_RESOURCES_CATALOG.length} read-only MCP Resources and{' '}
            {MCP_PROMPTS_CATALOG.length} guided Prompts.
          </p>
        </div>

        {CATEGORIES.map((category) => {
          const groupTools = MCP_TOOLS_CATALOG.filter((t) => t.category === category.key)
          return (
            <div key={category.key} className="space-y-3">
              <h3 className="text-lg font-semibold text-foreground">{category.label}</h3>
              <div className="space-y-3">
                {groupTools.map((tool) => (
                  <Card key={tool.name} className="p-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="rounded bg-muted px-2 py-0.5 font-mono text-sm font-semibold text-foreground">
                          {tool.name}
                        </code>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {tool.scope}
                        </Badge>
                        {tool.readOnly && <Badge variant="secondary">read-only</Badge>}
                        {tool.requiresConfirmation && (
                          <Badge variant="warning">confirmation required</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{tool.description}</p>
                      <div className="grid gap-3 text-xs sm:grid-cols-2">
                        <div>
                          <p className="font-medium text-foreground">Parameters</p>
                          <p className="mt-0.5 font-mono text-muted-foreground">{tool.parameters}</p>
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Example input</p>
                          <pre className="mt-1 overflow-x-auto rounded border border-border bg-muted/40 p-2 font-mono text-[11px] text-foreground">
                            {JSON.stringify(tool.example, null, 2)}
                          </pre>
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )
        })}
      </section>

      {/* Resources & Prompts */}
      <section aria-labelledby="res-prompts-heading" className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">MCP Resources ({MCP_RESOURCES_CATALOG.length})</CardTitle>
            <CardDescription>Public capability and format references</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {MCP_RESOURCES_CATALOG.map((r) => (
              <div key={r.uri}>
                <code className="font-mono text-foreground">{r.uri}</code>
                <p className="text-muted-foreground">{r.name}</p>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">MCP Prompts ({MCP_PROMPTS_CATALOG.length})</CardTitle>
            <CardDescription>Reusable workflow templates</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {MCP_PROMPTS_CATALOG.map((p) => (
              <div key={p.name}>
                <code className="font-mono text-foreground">{p.name}</code>
                <p className="text-muted-foreground">{p.description}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* Example Prompts */}
      <section id="prompts" aria-labelledby="example-prompts-heading" className="space-y-4">
        <h2 id="example-prompts-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
          Example Prompts
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {EXAMPLE_PROMPTS.map((prompt) => (
            <div
              key={prompt}
              className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>&ldquo;{prompt}&rdquo;</span>
            </div>
          ))}
        </div>
      </section>

      {/* Security */}
      <section id="security" aria-labelledby="sec-heading" className="space-y-4">
        <h2 id="sec-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          Security & Access Control
        </h2>
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <p>
                <strong className="text-foreground">Scoped OAuth 2.1 consent:</strong> Access tokens
                expire after 1 hour, refresh tokens rotate on every use, and every token is hashed
                with SHA-256 before storage. You choose which scopes to grant on{' '}
                <code className="font-mono text-xs">/oauth/authorize</code>.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                <strong className="text-foreground">Server-side enforcement & confirmation:</strong>{' '}
                Publication roles, draft ownership, and contributor restrictions are enforced
                independently in PostgreSQL. Publishing, unpublishing, scheduling, and deleting require
                explicit confirmation.
              </p>
            </div>
            <p>
              To disconnect an AI client immediately, open{' '}
              <Link href={ROUTES.dashboardDeveloper} className="text-primary underline">
                Dashboard → Developer / API
              </Link>{' '}
              and click <strong>Revoke access</strong> (or call <code className="font-mono text-xs">POST /api/oauth/revoke</code>).
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Troubleshooting */}
      <section id="troubleshooting" aria-labelledby="ts-heading" className="space-y-4">
        <h2 id="ts-heading" className="text-2xl font-semibold tracking-tight">
          Troubleshooting
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            {
              title: 'Authentication failures (401)',
              body: 'Check that your OAuth grant was not revoked or expired, refresh tokens rotate cleanly, or your bp_live_ Bearer token is intact.',
            },
            {
              title: 'Unsupported client / cloud localhost issue',
              body: 'Cloud assistants cannot reach http://localhost:3000/mcp. Deploy to HTTPS or use a client supporting custom local/Bearer headers.',
            },
            {
              title: 'Connection / Origin failures (403)',
              body: 'Ensure your client uses Streamable HTTP on /mcp and, if connecting from a browser app, its Origin is configured in MCP_ALLOWED_ORIGINS.',
            },
            {
              title: 'Missing permissions (403 INSUFFICIENT_SCOPE)',
              body: 'Re-authorize the client with the required scope (e.g., articles:publish) or confirm your publication role is not contributor.',
            },
            {
              title: 'Invalid article content (422)',
              body: 'Pass Tiptap JSON with { "type": "doc", "content": [...] } or use content_markdown on create_article.',
            },
            {
              title: 'Image upload error (503)',
              body: 'Headless image uploads require server-side SUPABASE_SERVICE_ROLE_KEY and valid PNG/JPEG/WebP/GIF bytes under 10 MB.',
            },
          ].map((item) => (
            <Card key={item.title} className="p-4">
              <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
            </Card>
          ))}
        </div>

        <Card className="p-5">
          <p className="text-sm text-muted-foreground">
            Prefer direct HTTP calls? See our{' '}
            <Link href={ROUTES.dashboardDeveloper} className="font-medium text-primary underline">
              REST API v1 Portal
            </Link>{' '}
            or the machine-readable{' '}
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary underline"
            >
              OpenAPI 3.1 specification
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            .
          </p>
        </Card>
      </section>
    </div>
  )
}
