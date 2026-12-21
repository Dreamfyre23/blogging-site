'use client'

import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ROUTES } from '@/lib/routes'

export function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      const nextParam = searchParams.get('next')
      const target = nextParam && nextParam.startsWith('/') ? nextParam : ROUTES.dashboard
      router.replace(target)
    }
  }, [isAuthenticated, isLoading, router, searchParams])

  if (isLoading || isAuthenticated) {
    return (
      <div
        role="status"
        aria-label="Checking authentication"
        className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-muted-foreground"
      >
        <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        <p className="text-xs">Loading...</p>
      </div>
    )
  }

  return <>{children}</>
}
