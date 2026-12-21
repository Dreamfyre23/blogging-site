import { NextRequest, NextResponse } from 'next/server'
import { generateApiToken } from '@/lib/api/authentication/tokens'
import { ALL_API_SCOPES } from '@/lib/api/constants'
import { parseJsonBody } from '@/lib/api/validation/requests'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import type { ApiScope } from '@/types/database.types'

export const dynamic = 'force-dynamic'

/**
 * Cookie-authenticated internal endpoint for generating a new personal API token.
 * The raw token is generated with crypto.randomBytes and returned ONCE; only its
 * SHA-256 hash and display prefix are stored in PostgreSQL.
 */
export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase is not configured.' },
      { status: 500 },
    )
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 },
    )
  }

  const parsed = await parseJsonBody(request, 64 * 1024)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.message }, { status: parsed.status })
  }

  const rawName = typeof parsed.body.name === 'string' ? parsed.body.name.trim() : ''
  if (rawName.length < 1 || rawName.length > 80) {
    return NextResponse.json(
      { error: 'Token name must be between 1 and 80 characters.' },
      { status: 422 },
    )
  }

  const rawScopes = Array.isArray(parsed.body.scopes) ? parsed.body.scopes : []
  const scopes = Array.from(
    new Set(
      rawScopes.filter((s): s is ApiScope =>
        typeof s === 'string' && (ALL_API_SCOPES as string[]).includes(s),
      ),
    ),
  )

  if (scopes.length === 0) {
    return NextResponse.json(
      { error: 'Select at least one valid API scope.' },
      { status: 422 },
    )
  }

  let expiresAt: string | null = null
  if (parsed.body.expires_at !== undefined && parsed.body.expires_at !== null && parsed.body.expires_at !== '') {
    if (typeof parsed.body.expires_at !== 'string') {
      return NextResponse.json({ error: 'Invalid expiration date.' }, { status: 422 })
    }
    const expDate = new Date(parsed.body.expires_at)
    if (Number.isNaN(expDate.getTime()) || expDate.getTime() <= Date.now() + 60_000) {
      return NextResponse.json(
        { error: 'Expiration date must be in the future.' },
        { status: 422 },
      )
    }
    expiresAt = expDate.toISOString()
  }

  const generated = generateApiToken()

  const { data, error } = await supabase
    .from('api_tokens')
    .insert({
      user_id: user.id,
      name: rawName,
      token_prefix: generated.tokenPrefix,
      token_hash: generated.tokenHash,
      scopes,
      expires_at: expiresAt,
    })
    .select('id, user_id, name, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at')
    .single()

  if (error || !data) {
    return NextResponse.json(
      { error: 'Unable to create API token. Please try again.' },
      { status: 500 },
    )
  }

  return NextResponse.json(
    {
      token: generated.rawToken,
      record: data,
    },
    {
      status: 201,
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  )
}
