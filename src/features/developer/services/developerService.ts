import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { ApiScope } from '@/types/database.types'
import type {
  ApiRequestLogRecord,
  ApiTokenMetadata,
  ApiUsageSummary,
} from '@/features/developer/types'

const TOKEN_COLUMNS =
  'id, user_id, name, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at'

export async function listApiTokens(): Promise<{ tokens: ApiTokenMetadata[]; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { tokens: [], error: 'Supabase is not configured.' }
  }

  const { data, error } = await supabase
    .from('api_tokens')
    .select(TOKEN_COLUMNS)
    .order('created_at', { ascending: false })

  if (error) {
    return { tokens: [], error: 'Unable to load API tokens.' }
  }

  return {
    tokens: (data ?? []).map((row) => ({
      ...row,
      scopes: row.scopes as ApiScope[],
    })),
  }
}

export async function createApiToken(input: {
  name: string
  scopes: ApiScope[]
  expires_at: string | null
}): Promise<{ token?: string; record?: ApiTokenMetadata; error?: string }> {
  try {
    const resp = await fetch('/api/developer/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })

    const json = (await resp.json()) as {
      token?: string
      record?: ApiTokenMetadata
      error?: string
    }

    if (!resp.ok || !json.token || !json.record) {
      return { error: json.error || 'Unable to create API token.' }
    }

    return {
      token: json.token,
      record: {
        ...json.record,
        scopes: json.record.scopes as ApiScope[],
      },
    }
  } catch {
    return { error: 'Network error while creating token.' }
  }
}

export async function revokeApiToken(tokenId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const { error } = await supabase
    .from('api_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', tokenId)

  if (error) return { error: 'Unable to revoke token.' }
  return {}
}

export async function deleteApiToken(tokenId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }

  const { error } = await supabase.from('api_tokens').delete().eq('id', tokenId)
  if (error) return { error: 'Unable to delete token.' }
  return {}
}

export async function getApiUsageSummary(): Promise<{ usage: ApiUsageSummary; error?: string }> {
  const empty: ApiUsageSummary = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    rateLimitEvents: 0,
    recentLogs: [],
  }

  if (!isSupabaseConfigured || !supabase) {
    return { usage: empty, error: 'Supabase is not configured.' }
  }

  const [totalRes, okRes, failRes, rlRes, logsRes] = await Promise.all([
    supabase.from('api_request_logs').select('id', { count: 'exact', head: true }),
    supabase
      .from('api_request_logs')
      .select('id', { count: 'exact', head: true })
      .gte('status_code', 200)
      .lt('status_code', 400),
    supabase
      .from('api_request_logs')
      .select('id', { count: 'exact', head: true })
      .gte('status_code', 400),
    supabase
      .from('api_request_logs')
      .select('id', { count: 'exact', head: true })
      .eq('rate_limited', true),
    supabase
      .from('api_request_logs')
      .select('id, request_id, token_id, method, path, action, status_code, error_code, rate_limited, client_id, duration_ms, created_at')
      .order('created_at', { ascending: false })
      .limit(25),
  ])

  if (logsRes.error) {
    return { usage: empty, error: 'Unable to load API usage logs.' }
  }

  return {
    usage: {
      totalRequests: totalRes.count ?? 0,
      successfulRequests: okRes.count ?? 0,
      failedRequests: failRes.count ?? 0,
      rateLimitEvents: rlRes.count ?? 0,
      recentLogs: (logsRes.data ?? []) as ApiRequestLogRecord[],
    },
  }
}

export interface AuthorizedOAuthGrant {
  id: string
  client_id: string
  client_name: string
  token_prefix: string
  scopes: ApiScope[]
  resource: string | null
  expires_at: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export async function listAuthorizedOAuthClients(): Promise<AuthorizedOAuthGrant[]> {
  if (!isSupabaseConfigured || !supabase) return []

  const { data } = await supabase
    .from('oauth_tokens')
    .select(
      'id, client_id, token_prefix, scopes, resource, expires_at, last_used_at, revoked_at, created_at, client:oauth_clients(client_name)',
    )
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(20)

  return (data ?? []).map((row) => {
    const cli = Array.isArray(row.client) ? row.client[0] : row.client
    return {
      id: row.id,
      client_id: row.client_id,
      client_name: cli?.client_name ?? 'MCP Client',
      token_prefix: row.token_prefix,
      scopes: row.scopes as ApiScope[],
      resource: row.resource,
      expires_at: row.expires_at,
      last_used_at: row.last_used_at,
      revoked_at: row.revoked_at,
      created_at: row.created_at,
    }
  })
}

export async function revokeOAuthGrant(grantId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase is not configured.' }
  }
  const { error } = await supabase
    .from('oauth_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', grantId)
  if (error) return { error: 'Unable to revoke OAuth authorization.' }
  return {}
}
