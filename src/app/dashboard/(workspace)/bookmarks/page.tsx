'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Bookmark, ChevronLeft, ChevronRight, Compass, Loader2, Trash2 } from 'lucide-react'
import { PublicArticleCard } from '@/components/articles/PublicArticleCard'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useToast } from '@/components/feedback/useToast'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import {
  listUserBookmarks,
  toggleBookmark,
} from '@/features/engagement/services/engagementService'
import type { BookmarkedArticleItem } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'

export default function BookmarksPage() {
  const { notify } = useToast()
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<BookmarkedArticleItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const pageSize = 12
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const load = useCallback(async (targetPage: number) => {
    try {
      const res = await listUserBookmarks(targetPage, pageSize)
      setItems(res.items)
      setTotal(res.total)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved articles.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    listUserBookmarks(page, pageSize)
      .then((res) => {
        if (cancelled) return
        setItems(res.items)
        setTotal(res.total)
        setError(null)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load saved articles.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page])

  async function handleRemove(articleId: string) {
    try {
      await toggleBookmark(articleId, false)
      notify({ title: 'Removed from saved articles', variant: 'success' })
      await load(page)
    } catch (err) {
      notify({
        title: 'Could not remove bookmark',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saved Articles"
        description="Your private reading list of bookmarked articles."
        action={
          <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            Explore articles
          </Link>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading saved articles…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
          {error}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved articles yet"
          description="Click the bookmark icon on any article card or article page to save it here for later reading."
          action={
            <Link href={ROUTES.explore} className={buttonVariants({ size: 'sm' })}>
              Discover articles
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="space-y-2">
              <PublicArticleCard article={item.article} />
              <div className="flex items-center justify-between px-2 text-xs text-muted-foreground">
                <span>Saved {formatDate(item.created_at)}</span>
                <button
                  type="button"
                  onClick={() => handleRemove(item.article_id)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>
            </div>
          ))}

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
