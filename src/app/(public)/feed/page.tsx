'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Compass, Loader2, Rss, Sparkles } from 'lucide-react'
import { PublicArticleCard } from '@/components/articles/PublicArticleCard'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { listPersonalizedFeed } from '@/features/engagement/services/engagementService'
import type { PublicArticleCardData } from '@/lib/publicArticleTypes'
import { ROUTES } from '@/lib/routes'

export default function PersonalizedFeedPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<PublicArticleCardData[]>([])
  const [total, setTotal] = useState(0)
  const [hasFollows, setHasFollows] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const pageSize = 12
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  useEffect(() => {
    if (authLoading || !isAuthenticated) return

    let cancelled = false
    listPersonalizedFeed(page, pageSize)
      .then((res) => {
        if (cancelled) return
        setItems(res.items)
        setTotal(res.total)
        setHasFollows(res.hasFollows)
        setError(null)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load your feed.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [authLoading, isAuthenticated, page])

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Your Reading Feed"
        description="Chronological stories from authors and publications you follow."
        action={
          <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            Explore writers
          </Link>
        }
      />

      {authLoading || (isAuthenticated && loading) ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading your feed…
        </div>
      ) : !isAuthenticated ? (
        <EmptyState
          icon={Sparkles}
          title="Sign in for a personalized feed"
          description="Follow authors and publications across the platform to build your personal chronological reading stream."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href={`${ROUTES.login}?next=${encodeURIComponent(ROUTES.feed)}`}
                className={buttonVariants({ size: 'sm' })}
              >
                Sign in
              </Link>
              <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Explore articles
              </Link>
            </div>
          }
        />
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
          {error}
        </div>
      ) : !hasFollows ? (
        <EmptyState
          icon={Compass}
          title="Follow authors or publications to get started"
          description="Your personalized feed fills automatically with newly published articles from writers and publications you follow."
          action={
            <Link href={ROUTES.explore} className={buttonVariants({ size: 'sm' })}>
              Discover authors & publications
            </Link>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Rss}
          title="No published articles yet"
          description="The authors and publications you follow have not published public articles yet."
          action={
            <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Browse latest articles
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4">
            {items.map((article) => (
              <PublicArticleCard key={article.id} article={article} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true)
                  setPage((p) => Math.max(1, p - 1))
                }}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => {
                  setLoading(true)
                  setPage((p) => Math.min(totalPages, p + 1))
                }}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
