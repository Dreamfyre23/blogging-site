'use client'

import { useState } from 'react'
import { Play, Shield } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PUBLIC_CLIENT_APP_KEY } from '@/lib/api/constants'

interface PlaygroundPreset {
  id: string
  label: string
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  path: string
  body?: string
}

const PRESETS: PlaygroundPreset[] = [
  { id: 'profile', label: 'GET /api/v1/profile', method: 'GET', path: '/api/v1/profile' },
  { id: 'pubs', label: 'GET /api/v1/publications', method: 'GET', path: '/api/v1/publications' },
  { id: 'list', label: 'GET /api/v1/articles', method: 'GET', path: '/api/v1/articles?page=1&page_size=10' },
  {
    id: 'create',
    label: 'POST /api/v1/articles',
    method: 'POST',
    path: '/api/v1/articles',
    body: JSON.stringify(
      {
        title: 'Playground Draft Article',
        excerpt: 'Created from the Developer Playground.',
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello from API v1!' }] }],
        },
        tags: ['api', 'playground'],
        visibility: 'public',
      },
      null,
      2,
    ),
  },
  { id: 'get', label: 'GET /api/v1/articles/:id', method: 'GET', path: '/api/v1/articles/<article-id>' },
  {
    id: 'patch',
    label: 'PATCH /api/v1/articles/:id',
    method: 'PATCH',
    path: '/api/v1/articles/<article-id>',
    body: JSON.stringify({ title: 'Updated via Playground' }, null, 2),
  },
  {
    id: 'publish',
    label: 'POST /api/v1/articles/:id/publish',
    method: 'POST',
    path: '/api/v1/articles/<article-id>/publish',
    body: JSON.stringify({ visibility: 'public' }, null, 2),
  },
  {
    id: 'unpublish',
    label: 'POST /api/v1/articles/:id/unpublish',
    method: 'POST',
    path: '/api/v1/articles/<article-id>/unpublish',
  },
  {
    id: 'schedule',
    label: 'POST /api/v1/articles/:id/schedule',
    method: 'POST',
    path: '/api/v1/articles/<article-id>/schedule',
    body: JSON.stringify({ scheduled_at: new Date(Date.now() + 3600_000).toISOString() }, null, 2),
  },
  { id: 'delete', label: 'DELETE /api/v1/articles/:id', method: 'DELETE', path: '/api/v1/articles/<article-id>' },
]

interface DeveloperPlaygroundTabProps {
  onRequestComplete: () => void
}

export function DeveloperPlaygroundTab({ onRequestComplete }: DeveloperPlaygroundTabProps) {
  const [token, setToken] = useState('')
  const [presetId, setPresetId] = useState('profile')
  const [method, setMethod] = useState<'GET' | 'POST' | 'PATCH' | 'DELETE'>('GET')
  const [path, setPath] = useState('/api/v1/profile')
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [body, setBody] = useState('')
  const [running, setRunning] = useState(false)
  const [responseStatus, setResponseStatus] = useState<number | null>(null)
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>({})
  const [responseBody, setResponseBody] = useState<string>('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  function handlePresetChange(nextId: string) {
    setPresetId(nextId)
    const preset = PRESETS.find((p) => p.id === nextId)
    if (!preset) return
    setMethod(preset.method)
    setPath(preset.path)
    setBody(preset.body ?? '')
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setResponseStatus(null)
    setResponseBody('')
    setResponseHeaders({})

    const cleanPath = path.trim()
    if (!cleanPath.startsWith('/api/v1/')) {
      setErrorMsg('Playground requests are restricted to /api/v1/* paths.')
      return
    }

    const cleanToken = token.trim()
    if (!cleanToken) {
      setErrorMsg('Paste a personal access token (kept only in memory on this page).')
      return
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${cleanToken}`,
      'X-App-Key': PUBLIC_CLIENT_APP_KEY,
    }
    if (idempotencyKey.trim()) {
      headers['Idempotency-Key'] = idempotencyKey.trim()
    }

    const init: RequestInit = { method, headers }
    if ((method === 'POST' || method === 'PATCH') && body.trim()) {
      headers['Content-Type'] = 'application/json'
      init.body = body
    }

    setRunning(true)
    try {
      const resp = await fetch(cleanPath, init)
      setResponseStatus(resp.status)

      const picked: Record<string, string> = {}
      for (const h of ['x-request-id', 'x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'x-idempotent-replay', 'retry-after']) {
        const val = resp.headers.get(h)
        if (val) picked[h] = val
      }
      setResponseHeaders(picked)

      if (resp.status === 204) {
        setResponseBody('(204 No Content)')
      } else {
        const text = await resp.text()
        try {
          setResponseBody(JSON.stringify(JSON.parse(text), null, 2))
        } catch {
          setResponseBody(text)
        }
      }
      onRequestComplete()
    } catch {
      setErrorMsg('Network error while executing playground request.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>API Playground</CardTitle>
        <CardDescription className="flex items-center gap-1.5">
          <Shield className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Tokens stay strictly in React memory — never stored in URLs, localStorage, or browser logs.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form onSubmit={handleSend} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="playground-token" className="text-xs font-medium text-foreground">
              Bearer token
            </label>
            <Input
              id="playground-token"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="bp_live_..."
              className="font-mono text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1.5 sm:col-span-5">
              <label htmlFor="playground-preset" className="text-xs font-medium text-foreground">
                Endpoint preset
              </label>
              <select
                id="playground-preset"
                value={presetId}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground"
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="playground-method" className="text-xs font-medium text-foreground">
                Method
              </label>
              <select
                id="playground-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as 'GET' | 'POST' | 'PATCH' | 'DELETE')}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 font-mono text-xs text-foreground"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-5">
              <label htmlFor="playground-path" className="text-xs font-medium text-foreground">
                Path
              </label>
              <Input
                id="playground-path"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
          </div>

          {(method === 'POST' || method === 'PATCH') && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="playground-idem" className="text-xs font-medium text-foreground">
                  Idempotency-Key (optional, 8–128 chars)
                </label>
                <Input
                  id="playground-idem"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  placeholder="optional-unique-request-key"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="playground-body" className="text-xs font-medium text-foreground">
                  JSON request body
                </label>
                <Textarea
                  id="playground-body"
                  rows={8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          <Button type="submit" disabled={running}>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Sending...' : 'Send request'}
          </Button>
        </form>

        {responseStatus !== null && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Response:</span>
              <Badge
                variant={responseStatus >= 400 ? 'warning' : 'success'}
                className="font-mono text-xs"
              >
                HTTP {responseStatus}
              </Badge>
              {Object.entries(responseHeaders).map(([k, v]) => (
                <Badge key={k} variant="outline" className="font-mono text-[10px]">
                  {k}: {v}
                </Badge>
              ))}
            </div>
            <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-muted/40 p-4 font-mono text-xs text-foreground">
              {responseBody}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
