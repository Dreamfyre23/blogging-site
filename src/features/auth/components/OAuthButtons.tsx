'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { signInWithOAuthProvider } from '@/features/auth/services/authService'
import type { OAuthProvider } from '@/features/auth/types'

interface OAuthButtonsProps {
  redirectPath?: string
  disabled?: boolean
  onError: (message: string) => void
}

export function OAuthButtons({ redirectPath = '/dashboard', disabled, onError }: OAuthButtonsProps) {
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null)

  async function handleOAuth(provider: OAuthProvider) {
    setLoadingProvider(provider)
    const result = await signInWithOAuthProvider(provider, redirectPath)
    if (result.error) {
      onError(result.error)
      setLoadingProvider(null)
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || loadingProvider !== null}
          onClick={() => void handleOAuth('google')}
          className="w-full"
        >
          {loadingProvider === 'google' ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
              />
            </svg>
          )}
          Google
        </Button>

        <Button
          type="button"
          variant="outline"
          disabled={disabled || loadingProvider !== null}
          onClick={() => void handleOAuth('azure')}
          className="w-full"
        >
          {loadingProvider === 'azure' ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 21 21" aria-hidden="true">
              <path fill="#F25022" d="M1 1h9v9H1z" />
              <path fill="#00A4EF" d="M1 11h9v9H1z" />
              <path fill="#7FBA00" d="M11 1h9v9h-9z" />
              <path fill="#FFB900" d="M11 11h9v9h-9z" />
            </svg>
          )}
          Microsoft
        </Button>
      </div>
      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          or continue with email
        </span>
        <div className="flex-1 border-t border-border" />
      </div>
    </div>
  )
}
