'use client'

import type { ReactNode } from 'react'
import { AuthProvider } from '@/features/auth/context/AuthProvider'
import { ToastProvider } from '@/components/feedback/ToastProvider'
import { WebMCPProvider } from '@/features/webmcp/webmcp-provider'

interface AppProvidersProps {
  children: ReactNode
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ToastProvider>
      <AuthProvider>
        <WebMCPProvider>{children}</WebMCPProvider>
      </AuthProvider>
    </ToastProvider>
  )
}
