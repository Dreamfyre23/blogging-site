'use client'

import { useState } from 'react'
import { Ban, Check, Copy, KeyRound, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { useToast } from '@/components/feedback/useToast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { API_SCOPES } from '@/lib/api/constants'
import {
  createApiToken,
  deleteApiToken,
  revokeApiToken,
} from '@/features/developer/services/developerService'
import type { ApiTokenMetadata } from '@/features/developer/types'
import type { ApiScope } from '@/types/database.types'
import { formatDate } from '@/utils/format'

interface DeveloperTokensTabProps {
  tokens: ApiTokenMetadata[]
  loading: boolean
  onRefresh: () => void
}

type ExpiryPreset = '30' | '90' | '365' | 'never' | 'custom'

export function DeveloperTokensTab({ tokens, loading, onRefresh }: DeveloperTokensTabProps) {
  const { notify } = useToast()
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<ApiScope[]>(['articles:read', 'profile:read'])
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>('90')
  const [customExpiry, setCustomExpiry] = useState('')
  const [creating, setCreating] = useState(false)
  const [revealedToken, setRevealedToken] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [nowTs] = useState(() => Date.now())

  const [pendingAction, setPendingAction] = useState<{
    type: 'revoke' | 'delete'
    token: ApiTokenMetadata
  } | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  function toggleScope(scope: ApiScope) {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    )
  }

  function resolveExpiresAt(): string | null | 'invalid' {
    if (expiryPreset === 'never') return null
    if (expiryPreset === 'custom') {
      if (!customExpiry) return 'invalid'
      const dt = new Date(customExpiry)
      if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now() + 60_000) return 'invalid'
      return dt.toISOString()
    }
    const days = Number.parseInt(expiryPreset, 10)
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      notify({ variant: 'error', title: 'Token name is required' })
      return
    }
    if (scopes.length === 0) {
      notify({ variant: 'error', title: 'Select at least one scope' })
      return
    }
    const expiresAt = resolveExpiresAt()
    if (expiresAt === 'invalid') {
      notify({ variant: 'error', title: 'Choose a future expiration date' })
      return
    }

    setCreating(true)
    const res = await createApiToken({
      name: name.trim(),
      scopes,
      expires_at: expiresAt,
    })
    setCreating(false)

    if (res.error || !res.token) {
      notify({ variant: 'error', title: res.error || 'Failed to create token' })
      return
    }

    setRevealedToken(res.token)
    setCopied(false)
    setName('')
    notify({ variant: 'success', title: 'API token created', description: 'Copy it now — it will not be shown again.' })
    onRefresh()
  }

  async function handleCopyToken() {
    if (!revealedToken) return
    await navigator.clipboard.writeText(revealedToken)
    setCopied(true)
    notify({ variant: 'success', title: 'Token copied to clipboard' })
    window.setTimeout(() => setCopied(false), 2000)
  }

  async function handleConfirmAction() {
    if (!pendingAction) return
    setActionLoading(true)
    const { type, token } = pendingAction
    const res = type === 'revoke' ? await revokeApiToken(token.id) : await deleteApiToken(token.id)
    setActionLoading(false)

    if (res.error) {
      notify({ variant: 'error', title: res.error })
    } else {
      notify({
        variant: 'success',
        title: type === 'revoke' ? `Revoked "${token.name}"` : `Deleted "${token.name}"`,
      })
      onRefresh()
    }
    setPendingAction(null)
  }

  function getTokenStatus(t: ApiTokenMetadata): { label: string; variant: 'success' | 'outline' | 'warning'; className?: string } {
    if (t.revoked_at) return { label: 'Revoked', variant: 'outline', className: 'border-destructive/40 text-destructive' }
    if (t.expires_at && new Date(t.expires_at).getTime() <= nowTs) {
      return { label: 'Expired', variant: 'warning' }
    }
    return { label: 'Active', variant: 'success' }
  }

  return (
    <div className="space-y-6">
      {revealedToken && (
        <Card className="border-primary/40 bg-accent/40">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Copy your new API token now</CardTitle>
            </div>
            <CardDescription>
              For security, only the SHA-256 hash is stored. You will not be able to view this token again after dismissing this banner.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="flex-1 break-all rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground">
                {revealedToken}
              </code>
              <Button size="sm" onClick={handleCopyToken}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy token'}
              </Button>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setRevealedToken(null)}>
              I have saved this token
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Create personal access token</CardTitle>
          <CardDescription>
            Grant only the scopes your integration requires. Tokens are hashed with SHA-256 before storage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="token-name" className="text-xs font-medium text-foreground">
                  Token name
                </label>
                <Input
                  id="token-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., CI Publishing Bot"
                  maxLength={80}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="token-expiry" className="text-xs font-medium text-foreground">
                  Expiration
                </label>
                <select
                  id="token-expiry"
                  value={expiryPreset}
                  onChange={(e) => setExpiryPreset(e.target.value as ExpiryPreset)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="365">1 year</option>
                  <option value="never">No expiration</option>
                  <option value="custom">Custom date</option>
                </select>
              </div>
            </div>

            {expiryPreset === 'custom' && (
              <div className="space-y-1.5 sm:max-w-xs">
                <label htmlFor="token-custom-expiry" className="text-xs font-medium text-foreground">
                  Expiration date
                </label>
                <Input
                  id="token-custom-expiry"
                  type="datetime-local"
                  value={customExpiry}
                  onChange={(e) => setCustomExpiry(e.target.value)}
                />
              </div>
            )}

            <fieldset className="space-y-2.5">
              <legend className="text-xs font-medium text-foreground">Scopes</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {API_SCOPES.map((scope) => {
                  const checked = scopes.includes(scope.value)
                  return (
                    <label
                      key={scope.value}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-xs transition-colors hover:bg-muted/40"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(scope.value)}
                        className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                      />
                      <span className="space-y-0.5">
                        <span className="block font-mono font-medium text-foreground">
                          {scope.value}
                        </span>
                        <span className="block text-muted-foreground">{scope.description}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <Button type="submit" disabled={creating}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {creating ? 'Generating...' : 'Generate token'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">
          Your tokens ({tokens.length})
        </h2>

        {!loading && tokens.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="No API tokens yet"
            description="Create a personal access token above to start publishing or automating workflows via /api/v1."
          />
        ) : (
          <div className="space-y-3">
            {tokens.map((t) => {
              const status = getTokenStatus(t)
              return (
                <Card key={t.id} className="p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                        <h3 className="font-semibold text-foreground">{t.name}</h3>
                        <Badge variant={status.variant} className={status.className}>
                          {status.label}
                        </Badge>
                      </div>
                      <code className="inline-block rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-foreground">
                        {t.token_prefix}••••••••
                      </code>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {t.scopes.map((s) => (
                          <Badge key={s} variant="outline" className="font-mono text-[11px]">
                            {s}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Created {formatDate(t.created_at)} · Last used{' '}
                        {t.last_used_at ? formatDate(t.last_used_at) : 'never'} ·{' '}
                        {t.expires_at ? `Expires ${formatDate(t.expires_at)}` : 'Never expires'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {!t.revoked_at && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPendingAction({ type: 'revoke', token: t })}
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          Revoke
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPendingAction({ type: 'delete', token: t })}
                        aria-label={`Delete ${t.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.type === 'revoke' ? 'Revoke API token?' : 'Delete API token?'}
        description={
          pendingAction?.type === 'revoke'
            ? `"${pendingAction.token.name}" will immediately stop working for all API requests.`
            : `"${pendingAction?.token.name}" will be permanently removed from your account.`
        }
        confirmLabel={pendingAction?.type === 'revoke' ? 'Revoke token' : 'Delete token'}
        destructive
        loading={actionLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  )
}
