'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { BellPlus, Check, Loader2, Users } from 'lucide-react'
import { useToast } from '@/components/feedback/useToast'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  getPublicationFollowStatus,
  togglePublicationFollow,
} from '@/features/engagement/services/engagementService'
import { ROUTES } from '@/lib/routes'

interface FollowPublicationButtonProps {
  publicationId: string
  publicationName: string
  initialFollowerCount?: number
}

export function FollowPublicationButton({
  publicationId,
  publicationName,
  initialFollowerCount = 0,
}: FollowPublicationButtonProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { notify } = useToast()
  const router = useRouter()
  const pathname = usePathname()

  const [followerCount, setFollowerCount] = useState(initialFollowerCount)
  const [isFollowing, setIsFollowing] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    getPublicationFollowStatus(publicationId)
      .then((res) => {
        if (cancelled) return
        setFollowerCount(res.followerCount)
        setIsFollowing(res.isFollowing)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [publicationId, authLoading, isAuthenticated])

  async function handleToggle() {
    if (!isAuthenticated) {
      notify({
        title: `Sign in to follow ${publicationName}`,
        variant: 'info',
      })
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || '/')}`)
      return
    }
    if (busy) return

    const prev = isFollowing
    const next = !prev
    setIsFollowing(next)
    setFollowerCount((c) => Math.max(0, c + (next ? 1 : -1)))
    setBusy(true)

    try {
      const persisted = await togglePublicationFollow(publicationId, next)
      setIsFollowing(persisted)
      notify({
        title: persisted ? `Following ${publicationName}` : `Unfollowed ${publicationName}`,
        variant: 'success',
      })
    } catch (err) {
      setIsFollowing(prev)
      setFollowerCount((c) => Math.max(0, c + (prev ? 1 : -1)))
      notify({
        title: 'Could not update follow status',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant={isFollowing ? 'secondary' : 'default'}
        size="sm"
        onClick={handleToggle}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : isFollowing ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          <BellPlus className="h-4 w-4" aria-hidden="true" />
        )}
        {isFollowing ? 'Following' : 'Follow publication'}
      </Button>
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <Users className="h-3.5 w-3.5" aria-hidden="true" />
        <strong className="font-semibold text-foreground tabular-nums">{followerCount}</strong>{' '}
        {followerCount === 1 ? 'follower' : 'followers'}
      </span>
    </div>
  )
}
