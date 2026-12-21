import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/types/database.types'

export interface GatewayRateLimit {
  allowed: boolean
  limit: number
  remaining: number
  user_limit: number
  user_remaining: number
  reset: number
}

export interface GatewayPagination {
  page: number
  page_size: number
  total: number
  total_pages: number
}

export interface GatewayResult {
  ok: boolean
  status: number
  error_code?: string
  error_message?: string
  data?: unknown
  pagination?: GatewayPagination
  rate_limit?: GatewayRateLimit
  replayed?: boolean
}

function getSupabaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.VITE_SUPABASE_URL?.trim() ||
    ''
  )
}

function getSupabaseAnonKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    ''
  )
}

/**
 * Stateless anon client for executing the authenticated `public.api_v1_execute`
 * gateway without reading or mutating browser auth cookies.
 */
export function createApiAnonClient(): SupabaseClient<Database> | null {
  const url = getSupabaseUrl()
  const key = getSupabaseAnonKey()
  if (!url || !key) return null

  return createClient<Database>(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

/**
 * Server-only Supabase admin client used strictly for headless Storage uploads
 * after API token, scope, rate-limit, and role checks have succeeded in Postgres.
 * Returns null if SUPABASE_SERVICE_ROLE_KEY is not configured in the server env.
 */
export function createServerStorageAdminClient(): SupabaseClient<Database> | null {
  const url = getSupabaseUrl()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || ''
  if (!url || !serviceKey) return null

  return createClient<Database>(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export async function callApiGateway(
  token: string,
  action: string,
  payload: Record<string, unknown>,
): Promise<GatewayResult> {
  const client = createApiAnonClient()
  if (!client) {
    return {
      ok: false,
      status: 500,
      error_code: 'CONFIGURATION_ERROR',
      error_message: 'API backend is not configured.',
    }
  }

  const { data, error } = await client.rpc('api_v1_execute', {
    p_token: token,
    p_action: action,
    p_payload: payload as Json,
  })

  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      ok: false,
      status: 500,
      error_code: 'INTERNAL_ERROR',
      error_message: 'An internal error occurred while processing the request.',
    }
  }

  return data as unknown as GatewayResult
}
