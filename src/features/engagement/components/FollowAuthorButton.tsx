'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Loader2, UserCheck, UserPlus, Users, X } from 'lucide-react'
import { useToast } from '@/components/feedback/useToast'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  getAuthorFollowStatus,
  listAuthorFollowers,
  listAuthorFollowing,
  toggleAuthorFollow,
} from '@/features/engagement/services/engagementService'
import type { FollowProfileItem } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'

interface AuthorFollowControlsProps {
  authorId: string
  authorName: string
  initialFollowerCount?: number
  initialFollowingCount?: number
  compact?: boolean
}

export function AuthorFollowControls({
  authorId,
  authorName,
  initialFollowerCount = 0,
  initialFollowingCount = 0,
  compact = false,
}: AuthorFollowControlsProps) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const { notify } = useToast()
  const router = useRouter()
  const pathname = usePathname()

  const [followerCount, setFollowerCount] = useState(initialFollowerCount)
  const [followingCount, setFollowingCount] = useState(initialFollowingCount)
  const [isFollowing, setIsFollowing] = useState(false)
  const [isSelf, setIsSelf] = useState(Boolean(user && user.id === authorId))
  const [busy, setBusy] = useState(false)

  const [listMode, setListMode] = useState<'followers' | 'following' | null>(null)
  const [listItems, setListItems] = useState<FollowProfileItem[]>([])
  const [listLoading, setListLoading] = useState(false)

  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    getAuthorFollowStatus(authorId)
      .then((res) => {
        if (cancelled) return
        setFollowerCount(res.followerCount)
        setFollowingCount(res.followingCount)
        setIsFollowing(res.isFollowing)
        setIsSelf(res.isSelf)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [authorId, authLoading, isAuthenticated])

  async function handleToggleFollow() {
    if (!isAuthenticated) {
      notify({
        title: `Sign in to follow ${authorName}`,
        variant: 'info',
      })
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || '/')}`)
      return
    }
    if (busy || isSelf) return

    const prev = isFollowing
    const next = !prev
    setIsFollowing(next)
    setFollowerCount((c) => Math.max(0, c + (next ? 1 : -1)))
    setBusy(true)

    try {
      const persisted = await toggleAuthorFollow(authorId, next)
      setIsFollowing(persisted)
      notify({
        title: persisted ? `Following ${authorName}` : `Unfollowed ${authorName}`,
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

  async function openFollowList(mode: 'followers' | 'following') {
    setListMode(mode)
    setListLoading(true)
    try {
      const items =
        mode === 'followers'
          ? await listAuthorFollowers(authorId)
          : await listAuthorFollowing(authorId)
      setListItems(items)
    } catch {
      setListItems([])
    } finally {
      setListLoading(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {!isSelf && (
          <Button
            type="button"
            variant={isFollowing ? 'secondary' : 'default'}
            size="sm"
            onClick={handleToggleFollow}
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isFollowing ? (
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            ) : (
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            )}
            {isFollowing ? 'Following' : 'Follow'}
          </Button>
        )}

        {!compact && (
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <button
              type="button"
              onClick={() => openFollowList('followers')}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <strong className="font-semibold text-foreground tabular-nums">{followerCount}</strong>{' '}
              {followerCount === 1 ? 'follower' : 'followers'}
            </button>
            <button
              type="button"
              onClick={() => openFollowList('following')}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <strong className="font-semibold text-foreground tabular-nums">{followingCount}</strong>{' '}
              following
            </button>
          </div>
        )}
      </div>

      {listMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={listMode === 'followers' ? 'Followers' : 'Following'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-[1px]"
          onClick={() => setListMode(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-semibold text-foreground">
                {listMode === 'followers' ? `Followers of ${authorName}` : `${authorName} is following`}
              </h2>
              <button
                type="button"
                onClick={() => setListMode(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {listLoading ? (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading…
                </div>
              ) : listItems.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {listMode === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
                </p>
              ) : (
                listItems.map((person) => (
                  <Link
                    key={person.id}
                    href={`/@${person.username}`}
                    onClick={() => setListMode(null)}
                    className="flex items-center gap-3 rounded-lg p-2 hover:bg-muted transition-colors"
                  >
                    <Avatar
                      name={person.display_name}
                      src={person.avatar_url ?? undefined}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {person.display_name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">@{person.username}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
