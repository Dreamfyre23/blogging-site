import { Suspense } from 'react'
import type { Metadata } from 'next'
import { RedirectIfAuthenticated } from '@/components/auth/RedirectIfAuthenticated'
import { LoginPage } from '@/views/auth/LoginPage'

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <RedirectIfAuthenticated>
        <LoginPage />
      </RedirectIfAuthenticated>
    </Suspense>
  )
}
