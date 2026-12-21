'use client'

import { useState } from 'react'
import { Bot, CheckCircle2, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { API_SCOPES } from '@/lib/api/constants'
import type { ApiScope } from '@/types/database.types'

interface OAuthConsentCardProps {
  userEmail: string
  clientId: string
  clientName: string
  redirectUri: string
  codeChallenge: string
  state?: string
  resource?: string
  requestedScopes: ApiScope[]
}

export function OAuthConsentCard({
  userEmail,
  clientId,
  clientName,
  redirectUri,
  codeChallenge,
  state,
  resource,
  requestedScopes,
}: OAuthConsentCardProps) {
  const [selectedScopes, setSelectedScopes] = useState<ApiScope[]>(requestedScopes)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const redirectOrigin = (() => {
    try {
      return new URL(redirectUri).origin
    } catch {
      return redirectUri
    }
  })()

  function toggleScope(scope: ApiScope) {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    )
  }

  async function handleApprove() {
    if (selectedScopes.length === 0) {
      setError('Select at least one permission scope to authorize this client.')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const resp = await fetch('/api/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          scopes: selectedScopes,
          state,
          resource,
        }),
      })
      const json = (await resp.json()) as { redirect_to?: string; error_description?: string }
      if (!resp.ok || !json.redirect_to) {
        setError(json.error_description || 'Unable to authorize this request.')
        setSubmitting(false)
        return
      }
      window.location.assign(json.redirect_to)
    } catch {
      setError('Network error while authorizing client.')
      setSubmitting(false)
    }
  }

  function handleDeny() {
    const denyUrl = new URL(redirectUri)
    denyUrl.searchParams.set('error', 'access_denied')
    denyUrl.searchParams.set('error_description', 'User denied access.')
    if (state) denyUrl.searchParams.set('state', state)
    window.location.assign(denyUrl.toString())
  }

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="default" className="inline-flex items-center gap-1">
            <Bot className="h-3 w-3" aria-hidden="true" />
            OAuth 2.1 Authorization
          </Badge>
          <span className="text-xs text-muted-foreground">PKCE S256</span>
        </div>
        <CardTitle className="text-xl">Authorize {clientName}</CardTitle>
        <CardDescription>
          <strong>{clientName}</strong> is requesting access to your Blogging Platform account (
          <span className="font-medium text-foreground">{userEmail}</span>).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs">
          <p className="text-muted-foreground">
            Redirect destination:{' '}
            <code className="font-mono text-foreground">{redirectOrigin}</code>
          </p>
          {resource && (
            <p className="text-muted-foreground">
              Target MCP resource:{' '}
              <code className="font-mono text-foreground">{resource}</code>
            </p>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-foreground">Permissions to grant</p>
          <div className="space-y-2">
            {API_SCOPES.filter((s) => requestedScopes.includes(s.value)).map((scope) => {
              const checked = selectedScopes.includes(scope.value)
              return (
                <label
                  key={scope.value}
                  className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-xs hover:bg-muted/40"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleScope(scope.value)}
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <span>
                    <span className="block font-mono font-medium text-foreground">
                      {scope.value}
                    </span>
                    <span className="block text-muted-foreground">{scope.description}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            You can revoke this integration at any time from{' '}
            <strong className="text-foreground">Dashboard → Developer / API</strong>.
          </span>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <Button type="button" variant="outline" disabled={submitting} onClick={handleDeny}>
            Deny
          </Button>
          <Button type="button" disabled={submitting} onClick={handleApprove}>
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            Approve access
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
