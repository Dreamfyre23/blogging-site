import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ResetPasswordPage } from '@/views/auth/ResetPasswordPage'

export const metadata: Metadata = {
  title: 'Reset password',
  robots: { index: false, follow: false },
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordPage />
    </Suspense>
  )
}
