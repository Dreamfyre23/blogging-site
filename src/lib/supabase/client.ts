import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || ''

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

let browserClient: SupabaseClient<Database> | null = null

/**
 * Cookie-aware browser Supabase client (singleton in the browser).
 */
export function createBrowserSupabaseClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured) return null
  if (typeof window === 'undefined') {
    // Avoid caching a singleton across requests during SSR evaluation
    return createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
  }
  if (!browserClient) {
    browserClient = createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
  }
  return browserClient
}

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createBrowserSupabaseClient()
  : null

export function getSupabaseClient(): SupabaseClient<Database> {
  const client = createBrowserSupabaseClient()
  if (!client) {
    throw new Error(
      'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or keep VITE_* in .env).',
    )
  }
  return client
}
