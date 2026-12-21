import { NextResponse, type NextRequest } from 'next/server'
import { ALL_API_SCOPES } from '@/lib/api/constants'
import { parseJsonBody } from '@/lib/api/validation/requests'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { ApiScope } from '@/types/database.types'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json(
      { error: 'server_error', error_description: 'Supabase is not configured.' },
      { status: 500 },
    )
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json(
      { error: 'access_denied', error_description: 'Authentication required.' },
      { status: 401 },
    )
  }

  const parsed = await parseJsonBody(request, 32 * 1024)
  if (!parsed.ok) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: parsed.message },
      { status: 400 },
    )
  }

  const clientId = typeof parsed.body.client_id === 'string' ? parsed.body.client_id.trim() : ''
  const redirectUri = typeof parsed.body.redirect_uri === 'string' ? parsed.body.redirect_uri.trim() : ''
  const codeChallenge =
    typeof parsed.body.code_challenge === 'string' ? parsed.body.code_challenge.trim() : ''
  const resource =
    typeof parsed.body.resource === 'string' && parsed.body.resource.trim()
      ? parsed.body.resource.trim()
      : undefined
  const state = typeof parsed.body.state === 'string' ? parsed.body.state : ''

  const rawScopes = Array.isArray(parsed.body.scopes) ? parsed.body.scopes : []
  const scopes = Array.from(
    new Set(
      rawScopes.filter(
        (s): s is ApiScope => typeof s === 'string' && (ALL_API_SCOPES as string[]).includes(s),
      ),
    ),
  )

  if (!clientId || !redirectUri || !codeChallenge || scopes.length === 0) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Missing required authorization parameters or scopes.' },
      { status: 400 },
    )
  }

  const { data, error } = await supabase.rpc('oauth_create_authorization_code', {
    p_client_id: clientId,
    p_redirect_uri: redirectUri,
    p_code_challenge: codeChallenge,
    p_scopes: scopes,
    p_resource: resource,
  })

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return NextResponse.json(
      { error: 'server_error', error_description: 'Unable to authorize OAuth request.' },
      { status: 500 },
    )
  }

  const res = data as Record<string, unknown>
  if (!res.ok || typeof res.code !== 'string') {
    return NextResponse.json(
      {
        error: typeof res.error === 'string' ? res.error : 'access_denied',
        error_description:
          typeof res.error_description === 'string' ? res.error_description : 'Authorization failed.',
      },
      { status: 400 },
    )
  }

  const redirectUrl = new URL(redirectUri)
  redirectUrl.searchParams.set('code', res.code)
  if (state) redirectUrl.searchParams.set('state', state)

  return NextResponse.json({ redirect_to: redirectUrl.toString() }, { headers: { 'Cache-Control': 'no-store' } })
}
