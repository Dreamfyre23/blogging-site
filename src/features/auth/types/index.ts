import type { Tables } from '@/types/database.types'

export type Profile = Pick<
  Tables<'profiles'>,
  'id' | 'username' | 'display_name' | 'bio' | 'avatar_url' | 'website_url' | 'created_at' | 'updated_at'
>

export type PublicProfile = Pick<
  Tables<'profiles'>,
  'id' | 'username' | 'display_name' | 'bio' | 'avatar_url' | 'website_url' | 'created_at'
>

export type OAuthProvider = 'google' | 'azure'

export interface SignUpInput {
  email: string
  password: string
  displayName: string
  username: string
}

export interface SignInInput {
  email: string
  password: string
}

export interface AuthResult {
  error?: string
  needsEmailVerification?: boolean
}
