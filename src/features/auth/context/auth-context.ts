import { createContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import type { Profile } from '@/features/auth/types'

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  isLoading: boolean
  isProfileLoading: boolean
  isAuthenticated: boolean
  isRecoverySession: boolean
  isConfigured: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<string | undefined>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
