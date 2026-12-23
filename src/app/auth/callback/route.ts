import { NextResponse, type NextRequest } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * Handles PKCE OAuth callbacks (Google, Microsoft/Azure, email verification)
 * by exchanging `?code=` for Supabase Auth session cookies on the server.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get('code')
  const rawNext = searchParams.get('next') ?? '/dashboard'
  const nextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard'

  if (!code) {
    return NextResponse.redirect(
      nextPath === '/reset-password'
        ? `${origin}/reset-password?error=recovery_missing_code`
        : `${origin}/login?error=oauth_missing_code`,
    )
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=auth_not_configured`)
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    return NextResponse.redirect(
      nextPath === '/reset-password'
        ? `${origin}/reset-password?error=recovery_link_expired`
        : `${origin}/login?error=oauth_callback_failed`,
    )
  }

  return NextResponse.redirect(`${origin}${nextPath}`)
}
