import { Suspense } from 'react'
import type { Metadata } from 'next'
import { RedirectIfAuthenticated } from '@/components/auth/RedirectIfAuthenticated'
import { SignupPage } from '@/views/auth/SignupPage'

export const metadata: Metadata = {
  title: 'Create account',
  robots: { index: false, follow: false },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <RedirectIfAuthenticated>
        <SignupPage />
      </RedirectIfAuthenticated>
    </Suspense>
  )
}
