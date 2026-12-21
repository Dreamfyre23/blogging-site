'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { AuthContext } from '@/features/auth/context/auth-context'
import { signOutUser } from '@/features/auth/services/authService'
import { getProfileById } from '@/features/users/services/profileService'
import type { Profile } from '@/features/auth/types'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured)
  const [isProfileLoading, setIsProfileLoading] = useState<boolean>(false)
  const [isRecoverySession, setIsRecoverySession] = useState<boolean>(false)

  // Avoid duplicate profile fetches for the same user (StrictMode, TOKEN_REFRESHED, etc.)
  const fetchedUserIdRef = useRef<string | null>(null)
  const inFlightUserIdRef = useRef<string | null>(null)

  const loadProfile = useCallback(async (userId: string, force = false) => {
    if (!force && (fetchedUserIdRef.current === userId || inFlightUserIdRef.current === userId)) {
      return
    }
    inFlightUserIdRef.current = userId
    setIsProfileLoading(true)

    const { profile: loaded } = await getProfileById(userId)

    // Guard against stale responses after sign-out or account switch
    if (inFlightUserIdRef.current === userId) {
      setProfile(loaded)
      fetchedUserIdRef.current = userId
      inFlightUserIdRef.current = null
      setIsProfileLoading(false)
    }
  }, [])

  const clearAuthState = useCallback(() => {
    setSession(null)
    setUser(null)
    setProfile(null)
    setIsRecoverySession(false)
    fetchedUserIdRef.current = null
    inFlightUserIdRef.current = null
    setIsProfileLoading(false)
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return
    }

    let mounted = true

    async function initSession() {
      const { data, error } = await supabase!.auth.getSession()
      if (!mounted) return

      if (error) {
        await supabase!.auth.signOut({ scope: 'local' }).catch(() => {})
        clearAuthState()
        setIsLoading(false)
        return
      }

      const initialSession = data.session
      setSession(initialSession)
      setUser(initialSession?.user ?? null)
      setIsLoading(false)

      if (initialSession?.user) {
        await loadProfile(initialSession.user.id)
      }
    }

    void initSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoverySession(true)
      } else if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        setIsRecoverySession(false)
      }

      if (event === 'SIGNED_OUT' || !nextSession) {
        clearAuthState()
        setIsLoading(false)
        return
      }

      setSession(nextSession)
      setUser(nextSession.user)
      setIsLoading(false)

      if (fetchedUserIdRef.current !== nextSession.user.id) {
        // Defer profile query outside auth callback to avoid deadlocks in supabase-js
        window.setTimeout(() => {
          if (mounted) {
            void loadProfile(nextSession.user.id)
          }
        }, 0)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [clearAuthState, loadProfile])

  const refreshProfile = useCallback(async () => {
    if (!user) return
    await loadProfile(user.id, true)
  }, [loadProfile, user])

  const signOut = useCallback(async () => {
    const result = await signOutUser()
    if (!result.error) {
      clearAuthState()
    }
    return result.error
  }, [clearAuthState])

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        isLoading,
        isProfileLoading,
        isAuthenticated: Boolean(session && user),
        isRecoverySession,
        isConfigured: isSupabaseConfigured,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
