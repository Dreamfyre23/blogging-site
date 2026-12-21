import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { WebMCPStatusCard } from '@/features/webmcp/components/WebMCPStatusCard'
import { WEBMCP_TOOL_CATALOG } from '@/features/webmcp/catalog'
import { absoluteUrl } from '@/lib/site'
import { ROUTES } from '@/lib/routes'

export const metadata: Metadata = {
  title: 'Connect Your AI Agent to Blogging Platform',
  description:
    'Guide to connecting compatible browser-based AI agents to Blogging Platform using the experimental WebMCP standard (document.modelContext).',
  alternates: { canonical: absoluteUrl('/developers/ai-agents') },
}

const EXAMPLE_PROMPTS = [
  'Create a new draft about AI security.',
  'List my latest articles.',
  'Find all unpublished drafts.',
  'Update the title of my latest article.',
  'Upload this image and use it as the cover image.',
  'Create an article under my Technology publication.',
  'Add SEO metadata to my draft.',
  'Schedule an article for publication tomorrow.',
  'Publish this approved draft.',
]

const CATEGORIES = [
  { key: 'articles', label: 'Article Management' },
  { key: 'media', label: 'Media Management' },
  { key: 'publications', label: 'Publications & Teams' },
  { key: 'seo', label: 'SEO, Tags & Metadata' },
] as const

export default function AiAgentsDocsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="space-y-4 border-b border-border pb-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default" className="inline-flex items-center gap-1">
            <Bot className="h-3 w-3" aria-hidden="true" />
            WebMCP
          </Badge>
          <Badge variant="outline">Experimental Browser API</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Connect Your AI Agent to Blogging Platform
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground">
          Blogging Platform supports <strong className="text-foreground">WebMCP</strong> (Web Model
          Context Protocol) via the browser-native{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground">
            document.modelContext.registerTool()
          </code>{' '}
          API. When signed in on a compatible browser, AI agents can discover structured tools to
          create drafts, edit content, manage SEO metadata, upload images, inspect publications, and
          publish or schedule articles — using your active website session with zero API keys to
          copy.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href={ROUTES.login}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Sign in to register tools
          </Link>
          <Link
            href={ROUTES.dashboardDeveloper}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Developer / REST API
          </Link>
        </div>
      </header>

      {/* Live Browser Status */}
      <section aria-labelledby="live-status-heading" className="space-y-3">
        <h2 id="live-status-heading" className="text-xl font-semibold tracking-tight">
          Live Browser Status
        </h2>
        <WebMCPStatusCard />
      </section>

      {/* Browser Compatibility */}
      <section id="compatibility" aria-labelledby="compat-heading" className="space-y-4">
        <h2 id="compat-heading" className="text-2xl font-semibold tracking-tight">
          Browser Compatibility
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Supported environments</CardTitle>
              <CardDescription>Experimental Chromium-based support</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <p>
                WebMCP is an <strong className="text-foreground">experimental web API</strong>. Full
                availability depends on both your browser build and the AI agent extension or
                browser-integrated agent you use.
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Compatible Chromium-based browsers (Chrome with WebMCP testing enabled;{' '}
                  <code className="font-mono text-xs text-foreground">waitForToolsUntil()</code>{' '}
                  requires Chrome 160+).
                </li>
                <li>
                  Feature flag:{' '}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                    chrome://flags/#enable-webmcp-testing
                  </code>{' '}
                  → <strong>Enabled</strong>.
                </li>
                <li>
                  Requires a <strong className="text-foreground">secure context</strong> (HTTPS in
                  production, or <code className="font-mono text-xs">http://localhost</code> during
                  local development).
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Limitations to expect</CardTitle>
              <CardDescription>Standard graceful fallback</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Firefox, Safari, and older Chromium builds do not currently expose{' '}
                  <code className="font-mono text-xs">document.modelContext</code>. The platform
                  works normally without WebMCP.
                </li>
                <li>
                  Tools are registered only while you are signed in and the Blogging Platform tab
                  remains open.
                </li>
                <li>
                  If your browser or agent does not support WebMCP, use the{' '}
                  <Link href="#rest-api" className="text-primary underline underline-offset-4">
                    REST API v1
                  </Link>{' '}
                  instead.
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Connection Instructions */}
      <section id="connect" aria-labelledby="connect-heading" className="space-y-4">
        <h2 id="connect-heading" className="text-2xl font-semibold tracking-tight">
          Connection Instructions
        </h2>
        <Card>
          <CardContent className="pt-6">
            <ol className="space-y-3 text-sm text-foreground">
              {[
                'Open a supported Chromium-based browser.',
                'Navigate to chrome://flags/#enable-webmcp-testing and set "WebMCP for testing" to Enabled (if required by your browser version).',
                'Restart the browser so the feature flag takes effect.',
                'Sign in to your Blogging Platform account.',
                'Keep the Blogging Platform open in the browser tab used by your compatible AI agent.',
                'Allow the compatible agent to discover the tools registered on this tab.',
                'Start managing your articles, images, publications, and SEO settings with natural language.',
              ].map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 text-muted-foreground">{step}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </section>

      {/* Available Tools */}
      <section id="tools" aria-labelledby="tools-heading" className="space-y-6">
        <div className="space-y-1">
          <h2 id="tools-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Wrench className="h-5 w-5 text-primary" aria-hidden="true" />
            Available Tools ({WEBMCP_TOOL_CATALOG.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            Generated directly from the registered tool catalog so documentation stays in sync with
            the live WebMCP provider.
          </p>
        </div>

        {CATEGORIES.map((category) => {
          const groupTools = WEBMCP_TOOL_CATALOG.filter((t) => t.category === category.key)
          return (
            <div key={category.key} className="space-y-3">
              <h3 className="text-lg font-semibold text-foreground">{category.label}</h3>
              <div className="space-y-3">
                {groupTools.map((tool) => {
                  const requiredFields = tool.inputSchema.required ?? []
                  return (
                    <Card key={tool.name} className="p-5">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded bg-muted px-2 py-0.5 font-mono text-sm font-semibold text-foreground">
                            {tool.name}
                          </code>
                          {tool.annotations?.readOnlyHint && (
                            <Badge variant="secondary">read-only</Badge>
                          )}
                          {tool.annotations?.consequentialHint && (
                            <Badge variant="warning">confirmation required</Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">{tool.description}</p>
                        <div className="grid gap-3 text-xs sm:grid-cols-2">
                          <div>
                            <p className="font-medium text-foreground">Required parameters</p>
                            <p className="mt-0.5 font-mono text-muted-foreground">
                              {requiredFields.length > 0 ? requiredFields.join(', ') : 'None'}
                            </p>
                          </div>
                          <div>
                            <p className="font-medium text-foreground">Required permissions</p>
                            <p className="mt-0.5 text-muted-foreground">
                              {tool.requiredPermissions}
                            </p>
                          </div>
                          <div>
                            <p className="font-medium text-foreground">Expected result</p>
                            <p className="mt-0.5 text-muted-foreground">{tool.expectedResult}</p>
                          </div>
                          <div>
                            <p className="font-medium text-foreground">Example input</p>
                            <pre className="mt-1 overflow-x-auto rounded border border-border bg-muted/40 p-2 font-mono text-[11px] text-foreground">
                              {JSON.stringify(tool.exampleInput, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </div>
          )
        })}
      </section>

      {/* Example Prompts */}
      <section id="prompts" aria-labelledby="prompts-heading" className="space-y-4">
        <h2 id="prompts-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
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

      {/* Security and Permissions */}
      <section id="security" aria-labelledby="security-heading" className="space-y-4">
        <h2 id="security-heading" className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          Security and Permissions
        </h2>
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <p>
                <strong className="text-foreground">Active session only:</strong> WebMCP reuses your
                authenticated Supabase browser session and enforces Row Level Security (RLS) on
                every query and storage write. No API tokens are created or exposed to agents.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                <strong className="text-foreground">Mandatory confirmation:</strong> High-impact and
                destructive actions (<code className="font-mono text-xs">delete_article</code>,{' '}
                <code className="font-mono text-xs">publish_article</code>,{' '}
                <code className="font-mono text-xs">unpublish_article</code>, and{' '}
                <code className="font-mono text-xs">schedule_article</code>) always prompt you with
                an in-app confirmation dialog before executing.
              </p>
            </div>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>Publication roles are enforced identically to the web dashboard (contributors cannot publish independently).</li>
              <li>
                <code className="font-mono text-xs">set_cover_image</code> accepts only images
                stored in your own <code className="font-mono text-xs">article-images</code> folder
                or a publication you own/admin.
              </li>
              <li>Signing out immediately unregisters all WebMCP tools via AbortSignal.</li>
            </ul>
          </CardContent>
        </Card>
      </section>

      {/* Troubleshooting */}
      <section id="troubleshooting" aria-labelledby="troubleshooting-heading" className="space-y-4">
        <h2 id="troubleshooting-heading" className="text-2xl font-semibold tracking-tight">
          Troubleshooting
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            {
              title: 'Browser does not support WebMCP',
              body: 'Switch to a Chromium build with experimental WebMCP support, or use the REST API v1 with a personal access token.',
            },
            {
              title: 'WebMCP flag is disabled',
              body: 'Open chrome://flags/#enable-webmcp-testing, enable "WebMCP for testing", and fully restart the browser.',
            },
            {
              title: 'Agent cannot discover tools',
              body: 'Ensure you are signed in, using HTTPS or localhost, and that the Blogging Platform tab is open and finished loading.',
            },
            {
              title: 'User is not authenticated',
              body: 'WebMCP tools are registered only after login. Sign in on this browser profile and refresh the tab.',
            },
            {
              title: 'Tool execution fails',
              body: 'Verify required UUIDs, future ISO timestamps for scheduling, or valid PNG/JPEG/WebP/GIF image bytes under 10 MB.',
            },
            {
              title: 'Permission denied',
              body: 'You may only access your own articles and publications you belong to. Contributors cannot publish or schedule directly.',
            },
          ].map((item) => (
            <Card key={item.title} className="p-4">
              <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Alternative REST API */}
      <section id="rest-api" aria-labelledby="rest-api-heading" className="space-y-3">
        <h2 id="rest-api-heading" className="text-2xl font-semibold tracking-tight">
          Alternative: REST API v1
        </h2>
        <Card className="p-6">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Using a CLI agent, server automation, or a browser that does not yet support WebMCP?
            Connect through our versioned REST API at{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              /api/v1
            </code>{' '}
            using scoped personal access tokens with idempotency and distributed rate limiting.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href={ROUTES.dashboardDeveloper}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Open Developer Portal
            </Link>
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              OpenAPI 3.1 Specification
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </Card>
      </section>
    </div>
  )
}
