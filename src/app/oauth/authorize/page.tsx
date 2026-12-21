import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { OAuthConsentCard } from '@/features/mcp/components/OAuthConsentCard'
import { ALL_API_SCOPES } from '@/lib/api/constants'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { ApiScope } from '@/types/database.types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Authorize MCP Client',
  robots: { index: false, follow: false },
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function firstParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '')
}

export default async function OAuthAuthorizePage(props: { searchParams: SearchParams }) {
  const sp = await props.searchParams

  const qs = new URLSearchParams()
  for (const [key, val] of Object.entries(sp)) {
    const single = firstParam(val)
    if (single) qs.set(key, single)
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Authentication unavailable</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Supabase authentication is not configured.
          </CardContent>
        </Card>
      </div>
    )
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const returnTo = `/oauth/authorize?${qs.toString()}`
    redirect(`/login?next=${encodeURIComponent(returnTo)}`)
  }

  const responseType = firstParam(sp.response_type).trim()
  const clientId = firstParam(sp.client_id).trim()
  const redirectUri = firstParam(sp.redirect_uri).trim()
  const codeChallenge = firstParam(sp.code_challenge).trim()
  const codeChallengeMethod = firstParam(sp.code_challenge_method).trim() || 'S256'
  const state = firstParam(sp.state).trim()
  const resource = firstParam(sp.resource).trim() || undefined
  const rawScope = firstParam(sp.scope).trim()

  const renderInvalid = (message: string) => (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>Invalid Authorization Request</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>{message}</p>
          <Link href="/" className="text-primary underline underline-offset-4">
            Return home
          </Link>
        </CardContent>
      </Card>
    </div>
  )

  if (responseType !== 'code') {
    return renderInvalid('Only OAuth 2.1 authorization_code flow (response_type=code) is supported.')
  }
  if (!clientId || !redirectUri) {
    return renderInvalid('Missing required client_id or redirect_uri parameter.')
  }
  if (codeChallengeMethod !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
    return renderInvalid('Valid PKCE S256 code_challenge is required.')
  }

  const { data: clientData } = await supabase.rpc('oauth_get_client', { p_client_id: clientId })
  const client =
    clientData && typeof clientData === 'object' && !Array.isArray(clientData)
      ? (clientData as { client_id?: string; client_name?: string; redirect_uris?: string[] })
      : null

  if (!client?.client_id || !Array.isArray(client.redirect_uris)) {
    return renderInvalid('Unknown or unregistered OAuth client_id.')
  }
  if (!client.redirect_uris.includes(redirectUri)) {
    return renderInvalid('Provided redirect_uri does not match the registered client redirect URIs.')
  }

  const requestedList = rawScope
    ? rawScope
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter((s): s is ApiScope => (ALL_API_SCOPES as string[]).includes(s))
    : ALL_API_SCOPES

  const requestedScopes: ApiScope[] =
    requestedList.length > 0 ? Array.from(new Set(requestedList)) : ['articles:read', 'profile:read']

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/20 px-4 py-12">
      <OAuthConsentCard
        userEmail={user.email ?? user.id}
        clientId={client.client_id}
        clientName={client.client_name || 'MCP Client'}
        redirectUri={redirectUri}
        codeChallenge={codeChallenge}
        state={state || undefined}
        resource={resource}
        requestedScopes={requestedScopes}
      />
    </div>
  )
}
