'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Check, Hand, Heart, MessageCircle, Share2 } from 'lucide-react'
import { useToast } from '@/components/feedback/useToast'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { BookmarkButton } from '@/features/engagement/components/BookmarkButton'
import {
  EngagementAuthError,
  getArticleEngagementSummary,
  setArticleReaction,
} from '@/features/engagement/services/engagementService'
import type { ArticleEngagementSummary } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { ReactionType } from '@/types/database.types'

interface ArticleReactionsBarProps {
  articleId: string
  initialSummary?: Partial<ArticleEngagementSummary>
  shareUrl?: string
}

export function ArticleReactionsBar({
  articleId,
  initialSummary,
  shareUrl,
}: ArticleReactionsBarProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { notify } = useToast()
  const router = useRouter()
  const pathname = usePathname()

  const [summary, setSummary] = useState<ArticleEngagementSummary>({
    like_count: initialSummary?.like_count ?? 0,
    clap_count: initialSummary?.clap_count ?? 0,
    bookmark_count: initialSummary?.bookmark_count ?? 0,
    comment_count: initialSummary?.comment_count ?? 0,
    viewer_reaction: initialSummary?.viewer_reaction ?? null,
    viewer_bookmarked: initialSummary?.viewer_bookmarked ?? false,
  })
  const [busyReaction, setBusyReaction] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    getArticleEngagementSummary(articleId)
      .then((fresh) => {
        if (!cancelled) setSummary(fresh)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [articleId, authLoading, isAuthenticated])

  async function handleReaction(type: ReactionType) {
    if (!isAuthenticated) {
      notify({
        title: 'Sign in to react to articles',
        variant: 'info',
      })
      router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || '/')}`)
      return
    }
    if (busyReaction) return

    const prev = summary
    const nextReaction: ReactionType | null = prev.viewer_reaction === type ? null : type

    const optimistic: ArticleEngagementSummary = {
      ...prev,
      viewer_reaction: nextReaction,
      like_count: Math.max(
        0,
        prev.like_count + (nextReaction === 'like' ? 1 : 0) - (prev.viewer_reaction === 'like' ? 1 : 0),
      ),
      clap_count: Math.max(
        0,
        prev.clap_count + (nextReaction === 'clap' ? 1 : 0) - (prev.viewer_reaction === 'clap' ? 1 : 0),
      ),
    }

    setSummary(optimistic)
    setBusyReaction(true)

    try {
      const confirmed = await setArticleReaction(articleId, nextReaction)
      setSummary(confirmed)
    } catch (err) {
      setSummary(prev)
      if (err instanceof EngagementAuthError) {
        router.push(`${ROUTES.login}?next=${encodeURIComponent(pathname || '/')}`)
      } else {
        notify({
          title: 'Could not update reaction',
          description: err instanceof Error ? err.message : 'Please try again.',
          variant: 'error',
        })
      }
    } finally {
      setBusyReaction(false)
    }
  }

  async function handleShare() {
    const url = shareUrl ?? (typeof window !== 'undefined' ? window.location.href : '')
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      notify({ title: 'Article link copied', variant: 'success' })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      notify({ title: 'Could not copy link', variant: 'error' })
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleReaction('like')}
          disabled={busyReaction}
          aria-pressed={summary.viewer_reaction === 'like'}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60',
            summary.viewer_reaction === 'like'
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Heart
            className={cn('h-4 w-4', summary.viewer_reaction === 'like' && 'fill-current')}
            aria-hidden="true"
          />
          <span>Like</span>
          <span className="tabular-nums text-xs">{summary.like_count}</span>
        </button>

        <button
          type="button"
          onClick={() => handleReaction('clap')}
          disabled={busyReaction}
          aria-pressed={summary.viewer_reaction === 'clap'}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60',
            summary.viewer_reaction === 'clap'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
              : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Hand
            className={cn('h-4 w-4', summary.viewer_reaction === 'clap' && 'fill-current')}
            aria-hidden="true"
          />
          <span>Clap</span>
          <span className="tabular-nums text-xs">{summary.clap_count}</span>
        </button>

        <a
          href="#comments"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>Comments</span>
          <span className="tabular-nums text-xs">{summary.comment_count}</span>
        </a>
      </div>

      <div className="flex items-center gap-2">
        <BookmarkButton
          articleId={articleId}
          initialBookmarked={summary.viewer_bookmarked}
          bookmarkCount={summary.bookmark_count}
          showCount
          onChanged={(nextBookmarked) =>
            setSummary((prev) => ({
              ...prev,
              viewer_bookmarked: nextBookmarked,
              bookmark_count: Math.max(0, prev.bookmark_count + (nextBookmarked ? 1 : -1)),
            }))
          }
        />

        <button
          type="button"
          onClick={handleShare}
          aria-label="Copy article link"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          ) : (
            <Share2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{copied ? 'Copied' : 'Share'}</span>
        </button>
      </div>
    </div>
  )
}
