'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Compass, History, Loader2, Trash2 } from 'lucide-react'
import { PublicArticleCard } from '@/components/articles/PublicArticleCard'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useToast } from '@/components/feedback/useToast'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import {
  clearReadingHistory,
  listReadingHistory,
  removeReadingHistoryItem,
} from '@/features/engagement/services/engagementService'
import type { ReadingHistoryItem } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'

export default function ReadingHistoryPage() {
  const { notify } = useToast()
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<ReadingHistoryItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)

  const pageSize = 12
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const load = useCallback(async (targetPage: number) => {
    try {
      const res = await listReadingHistory(targetPage, pageSize)
      setItems(res.items)
      setTotal(res.total)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reading history.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    listReadingHistory(page, pageSize)
      .then((res) => {
        if (cancelled) return
        setItems(res.items)
        setTotal(res.total)
        setError(null)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load reading history.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page])

  async function handleRemoveEntry(articleId: string) {
    try {
      await removeReadingHistoryItem(articleId)
      notify({ title: 'Removed from reading history', variant: 'success' })
      await load(page)
    } catch (err) {
      notify({
        title: 'Could not remove entry',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  async function handleConfirmClear() {
    if (clearing) return
    setClearing(true)
    try {
      await clearReadingHistory()
      setConfirmClearOpen(false)
      setPage(1)
      await load(1)
      notify({ title: 'Reading history cleared', variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not clear history',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setClearing(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reading History"
        description="Articles you have recently opened while signed in (private to your account)."
        action={
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmClearOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Clear history
              </Button>
            )}
            <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <Compass className="h-4 w-4" aria-hidden="true" />
              Explore
            </Link>
          </div>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading reading history…
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
          {error}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No reading history yet"
          description="Articles you read while signed in will appear here so you can easily pick up where you left off."
          action={
            <Link href={ROUTES.explore} className={buttonVariants({ size: 'sm' })}>
              Browse articles
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="space-y-2">
              <PublicArticleCard article={item.article} />
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-muted-foreground">
                <span>
                  Last read {formatDate(item.last_read_at)} · {item.read_count}{' '}
                  {item.read_count === 1 ? 'visit' : 'visits'}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveEntry(item.article_id)}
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

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear reading history?"
        description="This permanently removes all entries from your private reading history."
        confirmLabel="Clear history"
        destructive
        loading={clearing}
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  )
}
