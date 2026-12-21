'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, ChevronLeft, ChevronRight, Loader2, Settings } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useToast } from '@/components/feedback/useToast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { describeNotification } from '@/features/engagement/components/NotificationBell'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/engagement/services/engagementService'
import type { NotificationItem } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { formatDate } from '@/utils/format'

export default function NotificationsDashboardPage() {
  const { notify } = useToast()
  const router = useRouter()
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [markingAll, setMarkingAll] = useState(false)

  const pageSize = 20
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const load = useCallback(async (targetPage: number, onlyUnread: boolean) => {
    try {
      const res = await listNotifications(targetPage, pageSize, onlyUnread)
      setItems(res.items)
      setUnreadCount(res.unreadCount)
      setTotal(res.total)
    } catch (err) {
      notify({
        title: 'Unable to load notifications',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    let cancelled = false
    listNotifications(page, pageSize, unreadOnly)
      .then((res) => {
        if (cancelled) return
        setItems(res.items)
        setUnreadCount(res.unreadCount)
        setTotal(res.total)
      })
      .catch((err) => {
        if (!cancelled) {
          notify({
            title: 'Unable to load notifications',
            description: err instanceof Error ? err.message : 'Please try again.',
            variant: 'error',
          })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [notify, page, unreadOnly])

  async function handleOpenNotification(item: NotificationItem) {
    const { href } = describeNotification(item)
    if (!item.read_at) {
      await markNotificationRead(item.id).catch(() => undefined)
    }
    router.push(href)
  }

  async function handleMarkAllRead() {
    if (markingAll) return
    setMarkingAll(true)
    try {
      await markAllNotificationsRead()
      notify({ title: 'All notifications marked read', variant: 'success' })
      await load(page, unreadOnly)
    } catch (err) {
      notify({
        title: 'Could not mark notifications read',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Stay up to date with followers, reactions, comments, and new published stories."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={markingAll}
                onClick={handleMarkAllRead}
              >
                {markingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCheck className="h-4 w-4" aria-hidden="true" />
                )}
                Mark all read ({unreadCount})
              </Button>
            )}
            <Link
              href={ROUTES.dashboardSettings}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              Preferences
            </Link>
          </div>
        }
      />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={!unreadOnly ? 'default' : 'outline'}
          onClick={() => {
            setLoading(true)
            setUnreadOnly(false)
            setPage(1)
          }}
        >
          All
        </Button>
        <Button
          type="button"
          size="sm"
          variant={unreadOnly ? 'default' : 'outline'}
          onClick={() => {
            setLoading(true)
            setUnreadOnly(true)
            setPage(1)
          }}
        >
          Unread {unreadCount > 0 ? `(${unreadCount})` : ''}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading notifications…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          description="Notifications for followers, article reactions, comments, and followed publications will appear here."
        />
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {items.map((item) => {
            const { text } = describeNotification(item)
            const unread = !item.read_at
            return (
              <div
                key={item.id}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40',
                  unread && 'bg-primary/5',
                )}
              >
                <button
                  type="button"
                  onClick={() => handleOpenNotification(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <span
                    className={cn(
                      'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                      unread ? 'bg-primary' : 'bg-transparent',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-sm text-foreground', unread && 'font-medium')}>{text}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatDate(item.created_at)}</span>
                      {unread && <Badge variant="default">Unread</Badge>}
                    </div>
                  </div>
                </button>

                {unread && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      markNotificationRead(item.id)
                        .then(() => load(page, unreadOnly))
                        .catch(() => undefined)
                    }}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      )}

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
  )
}
