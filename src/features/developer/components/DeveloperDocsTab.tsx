'use client'

import { useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs } from '@/components/ui/tabs'
import { API_RATE_LIMITS, API_SCOPES, PUBLIC_CLIENT_APP_KEY } from '@/lib/api/constants'

interface DeveloperDocsTabProps {
  baseUrl: string
}

const ENDPOINTS = [
  { method: 'GET', path: '/articles', scope: 'articles:read', desc: 'List accessible articles with page, page_size (max 50), status, publication_id, search, sort, from_date, to_date.' },
  { method: 'POST', path: '/articles', scope: 'articles:write', desc: 'Create a draft or pending_review article (supports JSON or multipart/form-data with cover_image + inline images and Idempotency-Key).' },
  { method: 'GET', path: '/articles/:articleId', scope: 'articles:read', desc: 'Retrieve article details, tags, category, and canonical path.' },
  { method: 'PATCH', path: '/articles/:articleId', scope: 'articles:write', desc: 'Update title, slug, excerpt, Tiptap JSON content, tags, SEO fields, status, or multipart/form-data images.' },
  { method: 'DELETE', path: '/articles/:articleId', scope: 'articles:write', desc: 'Delete an article (204 No Content).' },
  { method: 'POST', path: '/articles/:articleId/publish', scope: 'articles:publish', desc: 'Publish immediately (optional visibility: public | unlisted).' },
  { method: 'POST', path: '/articles/:articleId/unpublish', scope: 'articles:publish', desc: 'Unpublish an article back to draft.' },
  { method: 'POST', path: '/articles/:articleId/schedule', scope: 'articles:publish', desc: 'Schedule publication with future ISO scheduled_at timestamp.' },
  { method: 'POST', path: '/media/upload', scope: 'media:write', desc: 'Upload PNG/JPEG/WebP/GIF (max 10 MB) as multipart/form-data. Requires server-side SUPABASE_SERVICE_ROLE_KEY.' },
  { method: 'GET', path: '/publications', scope: 'publications:read', desc: 'List publications you belong to with your role.' },
  { method: 'GET', path: '/publications/:publicationId', scope: 'publications:read', desc: 'Retrieve publication metadata, categories, and member count.' },
  { method: 'GET', path: '/profile', scope: 'profile:read', desc: 'Retrieve the authenticated token owner profile.' },
  { method: 'GET', path: '/bookmarks', scope: 'articles:read', desc: 'List your private bookmarked articles (paginated).' },
  { method: 'POST / DELETE', path: '/articles/:articleId/bookmark', scope: 'articles:write', desc: 'Bookmark or remove bookmark on a published article.' },
  { method: 'POST / DELETE', path: '/articles/:articleId/reactions', scope: 'articles:write', desc: 'Set/change (like or clap) or remove reaction on an article.' },
  { method: 'GET / POST', path: '/articles/:articleId/comments', scope: 'articles:read / write', desc: 'List published comments or post a comment/reply.' },
  { method: 'PATCH / DELETE', path: '/comments/:commentId', scope: 'articles:write', desc: 'Edit, moderate status, or soft-delete a comment.' },
  { method: 'POST / DELETE', path: '/comments/:commentId/reactions', scope: 'articles:write', desc: 'React to or remove reaction on a published comment.' },
  { method: 'POST / DELETE', path: '/authors/:userId/follow', scope: 'articles:write', desc: 'Follow or unfollow an author profile.' },
  { method: 'POST / DELETE', path: '/publications/:publicationId/follow', scope: 'articles:write', desc: 'Follow or unfollow a publication.' },
  { method: 'GET', path: '/notifications', scope: 'profile:read', desc: 'List in-app notifications and unread count.' },
  { method: 'POST', path: '/notifications/:notificationId/read', scope: 'articles:write', desc: 'Mark a notification as read (or POST /notifications/read-all).' },
  { method: 'GET', path: '/feed', scope: 'articles:read', desc: 'Personalized chronological feed from followed authors and publications.' },
  { method: 'GET / DELETE', path: '/history', scope: 'articles:read / write', desc: 'List or clear private reading history (?article_id= removes one).' },
]

const ERROR_CODES = [
  { code: 'BAD_REQUEST', status: '400', desc: 'Malformed JSON, invalid UUID, or invalid parameter format.' },
  { code: 'UNAUTHORIZED', status: '401', desc: 'Missing, malformed, or unrecognized Bearer token.' },
  { code: 'TOKEN_REVOKED / TOKEN_EXPIRED', status: '401', desc: 'Token has been revoked or passed its expiration timestamp.' },
  { code: 'FORBIDDEN / INSUFFICIENT_SCOPE', status: '403', desc: 'Missing required scope or insufficient publication role (e.g., contributor trying to publish).' },
  { code: 'NOT_FOUND', status: '404', desc: 'Requested resource does not exist.' },
  { code: 'CONFLICT / IDEMPOTENCY_CONFLICT', status: '409', desc: 'Duplicate slug or Idempotency-Key reused with a different body.' },
  { code: 'PAYLOAD_TOO_LARGE', status: '413', desc: 'JSON body exceeds 2 MB or image upload exceeds 10 MB.' },
  { code: 'VALIDATION_ERROR', status: '422', desc: 'Invalid title, status, visibility, MIME type, or future schedule date.' },
  { code: 'RATE_LIMITED', status: '429', desc: 'Per-token or per-user rate limit exceeded. Check Retry-After header.' },
  { code: 'STORAGE_SERVER_KEY_MISSING', status: '503', desc: 'SUPABASE_SERVICE_ROLE_KEY is not configured for headless Storage uploads.' },
]

export function DeveloperDocsTab({ baseUrl }: DeveloperDocsTabProps) {
  const [lang, setLang] = useState<'curl' | 'js' | 'py'>('curl')
  const [copied, setCopied] = useState(false)

  const snippets: Record<'curl' | 'js' | 'py', string> = {
    curl: `# Create a draft article, then publish it
curl -X POST ${baseUrl}/api/v1/articles \\
  -H "Authorization: Bearer bp_live_YOUR_TOKEN" \\
  -H "X-App-Key: ${PUBLIC_CLIENT_APP_KEY}" \\
  -H "Idempotency-Key: post-unique-0001" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "Automated Publishing Guide",
    "excerpt": "How to publish articles with REST API v1.",
    "content": {
      "type": "doc",
      "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Hello world!" }] }]
    },
    "tags": ["api", "automation"],
    "visibility": "public"
  }'

curl -X POST ${baseUrl}/api/v1/articles/ARTICLE_ID/publish \\
  -H "Authorization: Bearer bp_live_YOUR_TOKEN"

# Or upload cover + inline image in the same POST /articles request (requires articles:write + media:write + SUPABASE_SERVICE_ROLE_KEY):
curl -X POST ${baseUrl}/api/v1/articles \\
  -H "Authorization: Bearer bp_live_YOUR_TOKEN" \\
  -F 'payload={"title":"Post with Images","content":{"type":"doc","content":[{"type":"image","attrs":{"src":"attachment://diagram.png","alt":"Architecture"}}]}}' \\
  -F "cover_image=@./cover.png" \\
  -F "images=@./diagram.png"`,
    js: `const BASE = '${baseUrl}/api/v1';
const TOKEN = process.env.BLOG_API_TOKEN;

const created = await fetch(\`\${BASE}/articles\`, {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${TOKEN}\`,
    'X-App-Key': '${PUBLIC_CLIENT_APP_KEY}',
    'Idempotency-Key': 'post-unique-0001',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    title: 'Automated Publishing Guide',
    excerpt: 'How to publish articles with REST API v1.',
    content: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello world!' }] }],
    },
    tags: ['api', 'automation'],
  }),
}).then((r) => r.json());

if (created.success) {
  await fetch(\`\${BASE}/articles/\${created.data.id}/publish\`, {
    method: 'POST',
    headers: { 'Authorization': \`Bearer \${TOKEN}\` },
  });
}

// Single-request multipart upload (cover + inline image):
const form = new FormData();
form.set('payload', JSON.stringify({
  title: 'Post with Attached Images',
  content: {
    type: 'doc',
    content: [{ type: 'image', attrs: { src: 'attachment://diagram.png', alt: 'Diagram' } }],
  },
}));
form.set('cover_image', coverBlob, 'cover.png');
form.append('images', diagramBlob, 'diagram.png');
await fetch(\`\${BASE}/articles\`, {
  method: 'POST',
  headers: { 'Authorization': \`Bearer \${TOKEN}\` },
  body: form,
});`,
    py: `import os
import json
import requests

BASE = "${baseUrl}/api/v1"
HEADERS = {
    "Authorization": f"Bearer {os.environ['BLOG_API_TOKEN']}",
    "X-App-Key": "${PUBLIC_CLIENT_APP_KEY}",
    "Idempotency-Key": "post-unique-0001",
}

res = requests.post(f"{BASE}/articles", headers=HEADERS, json={
    "title": "Automated Publishing Guide",
    "excerpt": "How to publish articles with REST API v1.",
    "content": {
        "type": "doc",
        "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Hello world!"}]}],
    },
    "tags": ["api", "automation"],
})
res.raise_for_status()
article_id = res.json()["data"]["id"]

requests.post(f"{BASE}/articles/{article_id}/publish", headers=HEADERS).raise_for_status()

# Or upload cover + inline image in one multipart/form-data POST /articles call:
payload = {
    "title": "Post with Attached Images",
    "content": {
        "type": "doc",
        "content": [{"type": "image", "attrs": {"src": "attachment://diagram.png", "alt": "Diagram"}}],
    },
}
with open("cover.png", "rb") as cover, open("diagram.png", "rb") as diag:
    requests.post(
        f"{BASE}/articles",
        headers={"Authorization": f"Bearer {os.environ['BLOG_API_TOKEN']}"},
        data={"payload": json.dumps(payload)},
        files=[("cover_image", ("cover.png", cover, "image/png")), ("images", ("diagram.png", diag, "image/png"))],
    ).raise_for_status()`,
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(snippets[lang])
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Endpoint reference</CardTitle>
            <CardDescription>
              All responses use a consistent JSON envelope with{' '}
              <code className="font-mono text-xs">success</code>,{' '}
              <code className="font-mono text-xs">data</code> /{' '}
              <code className="font-mono text-xs">error</code>, and{' '}
              <code className="font-mono text-xs">meta.request_id</code>.
            </CardDescription>
          </div>
          <a
            href="/api/v1/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium hover:bg-muted"
          >
            OpenAPI 3.1 Spec
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Method</th>
                <th className="py-2 pr-3 font-medium">Path</th>
                <th className="py-2 pr-3 font-medium">Required Scope</th>
                <th className="py-2 font-medium">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`}>
                  <td className="py-2.5 pr-3">
                    <Badge
                      variant={
                        ep.method === 'DELETE'
                          ? 'warning'
                          : ep.method === 'GET'
                            ? 'secondary'
                            : 'default'
                      }
                      className="font-mono text-[10px]"
                    >
                      {ep.method}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-foreground">{ep.path}</td>
                  <td className="py-2.5 pr-3">
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                      {ep.scope}
                    </code>
                  </td>
                  <td className="py-2.5 text-muted-foreground">{ep.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Code examples</CardTitle>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input px-2.5 text-xs font-medium hover:bg-muted cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <Tabs
            items={[
              { value: 'curl', label: 'cURL' },
              { value: 'js', label: 'JavaScript' },
              { value: 'py', label: 'Python' },
            ]}
            value={lang}
            onChange={setLang}
          />
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-4 font-mono text-xs leading-relaxed text-foreground">
            {snippets[lang]}
          </pre>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Token scopes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {API_SCOPES.map((s) => (
              <div key={s.value} className="space-y-0.5">
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                  {s.value}
                </code>
                <p className="text-muted-foreground">{s.description}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pagination & rate limits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-muted-foreground">
            <p>
              List endpoints accept <code className="font-mono text-foreground">page</code> (default 1) and{' '}
              <code className="font-mono text-foreground">page_size</code> (default 20, max 50). Totals are returned in{' '}
              <code className="font-mono text-foreground">meta.pagination</code>.
            </p>
            <p>
              Limits: <strong className="text-foreground">{API_RATE_LIMITS.perTokenPerMinute}/min per token</strong> and{' '}
              <strong className="text-foreground">{API_RATE_LIMITS.perUserPerMinute}/min per user</strong>, enforced atomically in PostgreSQL across all server instances.
            </p>
            <p>
              Response headers: <code className="font-mono text-foreground">X-RateLimit-Limit</code>,{' '}
              <code className="font-mono text-foreground">X-RateLimit-Remaining</code>,{' '}
              <code className="font-mono text-foreground">X-RateLimit-Reset</code>,{' '}
              <code className="font-mono text-foreground">Retry-After</code> (on 429).
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Error codes</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-3 font-medium">HTTP</th>
                <th className="py-2 pr-3 font-medium">Code</th>
                <th className="py-2 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {ERROR_CODES.map((row) => (
                <tr key={row.code}>
                  <td className="py-2 pr-3 font-mono font-medium">{row.status}</td>
                  <td className="py-2 pr-3 font-mono text-foreground">{row.code}</td>
                  <td className="py-2 text-muted-foreground">{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
