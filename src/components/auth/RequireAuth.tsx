'use client'

import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ROUTES } from '@/lib/routes'

/**
 * Client-side auth boundary matching server-side `src/proxy.ts` protection.
 * Database RLS remains the authoritative security boundary.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const query = searchParams.toString()
      const returnTo = `${pathname}${query ? `?${query}` : ''}`
      router.replace(`${ROUTES.login}?next=${encodeURIComponent(returnTo)}`)
    }
  }, [isAuthenticated, isLoading, pathname, router, searchParams])

  if (isLoading || !isAuthenticated) {
    return (
      <div
        role="status"
        aria-label="Checking authentication"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground"
      >
        <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm">Verifying session...</p>
      </div>
    )
  }

  return <>{children}</>
}
