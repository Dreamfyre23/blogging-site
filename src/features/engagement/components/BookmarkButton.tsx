'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Bookmark, Loader2 } from 'lucide-react'
import { useToast } from '@/components/feedback/useToast'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  EngagementAuthError,
  getViewerBookmarkedArticleIds,
  toggleBookmark,
} from '@/features/engagement/services/engagementService'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

interface BookmarkButtonProps {
  articleId: string
  initialBookmarked?: boolean
  bookmarkCount?: number
  showCount?: boolean
  compact?: boolean
  onChanged?: (bookmarked: boolean) => void
  className?: string
}

export function BookmarkButton({
  articleId,
  initialBookmarked = false,
  bookmarkCount,
  showCount = false,
  compact = false,
  onChanged,
  className,
}: BookmarkButtonProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { notify } = useToast()
  const router = useRouter()
  const pathname = usePathname()

  const [bookmarkedOverride, setBookmarkedOverride] = useState<boolean | null>(null)
  const [countDelta, setCountDelta] = useState(0)
  const [busy, setBusy] = useState(false)

  const bookmarked = bookmarkedOverride ?? initialBookmarked
  const count = Math.max(0, (bookmarkCount ?? 0) + countDelta)

  useEffect(() => {
    if (authLoading || !isAuthenticated) return
    let cancelled = false
    getViewerBookmarkedArticleIds([articleId])
      .then((ids) => {
        if (!cancelled) {
          setBookmarkedOverride(ids.has(articleId))
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [articleId, authLoading, isAuthenticated])

  async function handleToggle(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()

    if (!isAuthenticated) {
      notify({
        title: 'Sign in to save articles',
        description: 'Redirecting you to sign in so you can bookmark articles.',
        variant: 'info',
      })
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || '/')}`)
      return
    }

    if (busy) return
    const prevBookmarked = bookmarked
    const nextBookmarked = !prevBookmarked
    setBookmarkedOverride(nextBookmarked)
    setCountDelta((d) => d + (nextBookmarked ? 1 : -1))
    setBusy(true)

    try {
      const persisted = await toggleBookmark(articleId, nextBookmarked)
      setBookmarkedOverride(persisted)
      onChanged?.(persisted)
      notify({
        title: persisted ? 'Saved to bookmarks' : 'Removed from bookmarks',
        variant: 'success',
      })
    } catch (err) {
      setBookmarkedOverride(prevBookmarked)
      setCountDelta((d) => d + (prevBookmarked ? 1 : -1))
      if (err instanceof EngagementAuthError) {
        router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || '/')}`)
      } else {
        notify({
          title: 'Could not update bookmark',
          description: err instanceof Error ? err.message : 'Please try again.',
          variant: 'error',
        })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      aria-pressed={bookmarked}
      aria-label={bookmarked ? 'Remove bookmark' : 'Save article to bookmarks'}
      title={bookmarked ? 'Remove bookmark' : 'Save article'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full text-sm transition-colors disabled:opacity-60',
        compact
          ? 'p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground'
          : 'border px-3 py-1.5 font-medium',
        !compact &&
          (bookmarked
            ? 'border-primary/40 bg-primary/10 text-primary'
            : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'),
        compact && bookmarked && 'text-primary',
        className,
      )}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <Bookmark
          className={cn('h-4 w-4', bookmarked && 'fill-current')}
          aria-hidden="true"
        />
      )}
      {!compact && <span>{bookmarked ? 'Saved' : 'Save'}</span>}
      {showCount && <span className="tabular-nums text-xs">{count}</span>}
    </button>
  )
}
