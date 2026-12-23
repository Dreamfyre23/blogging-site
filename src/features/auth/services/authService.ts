import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { isUsernameAvailable } from '@/features/users/services/profileService'
import { normalizeUsername } from '@/features/auth/utils/validation'
import type { AuthResult, OAuthProvider, SignInInput, SignUpInput } from '@/features/auth/types'

function mapAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase()

  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in.'
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email address already exists.'
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Password does not meet the minimum security requirements.'
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'This OAuth provider is not enabled yet. Configure it in the Supabase Dashboard under Authentication → Providers.'
  }
  if (lower.includes('same_password') || lower.includes('should be different from the old')) {
    return 'Please choose a new password different from your current one.'
  }
  if (lower.includes('session missing') || lower.includes('auth session missing')) {
    return 'Your reset session has expired. Please request a new password reset email.'
  }

  return 'Unable to complete the request right now. Please try again.'
}

function getClientOrError(): { error: string } | { client: NonNullable<typeof supabase> } {
  if (!isSupabaseConfigured || !supabase) {
    return {
      error: 'Authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your local .env file.',
    }
  }
  return { client: supabase }
}

export async function signUpWithEmail(input: SignUpInput): Promise<AuthResult> {
  const resolved = getClientOrError()
  if ('error' in resolved) return resolved

  const username = normalizeUsername(input.username)
  const displayName = input.displayName.trim()
  const email = input.email.trim().toLowerCase()

  const availability = await isUsernameAvailable(username)
  if (availability.error) {
    return { error: availability.error }
  }
  if (!availability.available) {
    return { error: 'That username is already taken. Please choose another.' }
  }

  const { data, error } = await resolved.client.auth.signUp({
    email,
    password: input.password,
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback?next=/login`,
      data: {
        display_name: displayName,
        username,
      },
    },
  })

  if (error) {
    return { error: mapAuthError(error.message) }
  }

  // Supabase returns an obfuscated empty identities array for duplicate emails when enumeration protection is on.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: 'An account with this email address already exists.' }
  }

  return {
    needsEmailVerification: !data.session,
  }
}

export async function signInWithEmail(input: SignInInput): Promise<AuthResult> {
  const resolved = getClientOrError()
  if ('error' in resolved) return resolved

  const { error } = await resolved.client.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  })

  if (error) {
    return { error: mapAuthError(error.message) }
  }

  return {}
}

export async function signInWithOAuthProvider(
  provider: OAuthProvider,
  redirectPath = '/dashboard',
): Promise<AuthResult> {
  const resolved = getClientOrError()
  if ('error' in resolved) return resolved

  const safePath =
    redirectPath.startsWith('/') && !redirectPath.startsWith('//') ? redirectPath : '/dashboard'
  const { error } = await resolved.client.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safePath)}`,
      ...(provider === 'azure' ? { scopes: 'email' } : {}),
    },
  })

  if (error) {
    return { error: mapAuthError(error.message) }
  }

  return {}
}

export async function signOutUser(): Promise<AuthResult> {
  const resolved = getClientOrError()
  if ('error' in resolved) return resolved

  const { error } = await resolved.client.auth.signOut()
  if (error) {
    return { error: mapAuthError(error.message) }
  }

  return {}
}

export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const resolved = getClientOrError()
  if ('error' in resolved) return resolved

  const { error } = await resolved.client.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    },
  )

  if (error) {
    return { error: mapAuthError(error.message) }
  }

  return {}
}

export async function updateUserPassword(newPassword: string): Promise<AuthResult> {
  const resolved = getClientOrError()
  if ('error' in resolved) return resolved

  const { error } = await resolved.client.auth.updateUser({
    password: newPassword,
  })

  if (error) {
    return { error: mapAuthError(error.message) }
  }

  return {}
}
