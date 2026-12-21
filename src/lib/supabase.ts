/**
 * Re-exports the cookie-based browser Supabase client so existing feature services
 * continue importing from `@/lib/supabase` unchanged.
 */
export {
  createBrowserSupabaseClient,
  getSupabaseClient,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase/client'
