'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { recordArticleRead } from '@/features/engagement/services/engagementService'

export function ReadingHistoryTracker({ articleId }: { articleId: string }) {
  const { isAuthenticated, isLoading } = useAuth()
  const recordedIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (isLoading || !isAuthenticated) return
    if (recordedIdRef.current === articleId) return
    recordedIdRef.current = articleId

    recordArticleRead(articleId).catch(() => {
      // Non-critical telemetry; reset only if we want retry, keep silent on network hiccup
    })
  }, [articleId, isAuthenticated, isLoading])

  return null
}
