'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, Loader2, Settings } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/engagement/services/engagementService'
import type { NotificationItem } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { formatDate } from '@/utils/format'

export function describeNotification(item: NotificationItem): { text: string; href: string } {
  const payload = item.payload || {}
  const actor =
    (typeof payload.actor_name === 'string' && payload.actor_name) ||
    (typeof payload.actor_username === 'string' && `@${payload.actor_username}`) ||
    'Someone'
  const actorUsername = typeof payload.actor_username === 'string' ? payload.actor_username : null
  const title = typeof payload.article_title === 'string' ? payload.article_title : 'your article'
  const targetPath = typeof payload.target_path === 'string' ? payload.target_path : null

  switch (item.type) {
    case 'follow_author':
      return {
        text: `${actor} started following you.`,
        href: actorUsername ? `/@${actorUsername}` : ROUTES.dashboardNotifications,
      }
    case 'article_reaction': {
      const kind = payload.reaction_type === 'clap' ? 'clapped for' : 'liked'
      return {
        text: `${actor} ${kind} "${title}".`,
        href: targetPath || ROUTES.dashboardNotifications,
      }
    }
    case 'article_comment':
      return {
        text: `${actor} commented on "${title}".`,
        href: targetPath || ROUTES.dashboardNotifications,
      }
    case 'comment_reply':
      return {
        text: `${actor} replied to your comment on "${title}".`,
        href: targetPath || ROUTES.dashboardNotifications,
      }
    case 'comment_reaction':
      return {
        text: `${actor} reacted to your comment on "${title}".`,
        href: targetPath || ROUTES.dashboardNotifications,
      }
    case 'followed_publish': {
      const pubName = typeof payload.publication_name === 'string' ? payload.publication_name : null
      return {
        text: pubName
          ? `${actor} published "${title}" in ${pubName}.`
          : `${actor} published "${title}".`,
        href: targetPath || ROUTES.feed,
      }
    }
    default:
      return { text: 'New notification.', href: ROUTES.dashboardNotifications }
  }
}

export function NotificationBell() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const router = useRouter()

  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return
    try {
      const res = await listNotifications(1, 8, false)
      setItems(res.items)
      setUnreadCount(res.unreadCount)
    } catch {
      // Keep quiet in navbar
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (authLoading || !isAuthenticated) return
    let cancelled = false
    listNotifications(1, 8, false)
      .then((res) => {
        if (cancelled) return
        setItems(res.items)
        setUnreadCount(res.unreadCount)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [authLoading, isAuthenticated])

  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  if (authLoading || !isAuthenticated) return null

  async function handleClickItem(item: NotificationItem) {
    const { href } = describeNotification(item)
    if (!item.read_at) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n)),
      )
      setUnreadCount((c) => Math.max(0, c - 1))
      markNotificationRead(item.id).catch(() => undefined)
    }
    setOpen(false)
    router.push(href)
  }

  async function handleMarkAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })))
    setUnreadCount(0)
    await markAllNotificationsRead().catch(() => undefined)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) void refresh()
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-lg sm:w-96 z-50">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-sm font-semibold text-foreground">Notifications</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all read
                </button>
              )}
              <Link
                href={ROUTES.dashboardSettings}
                onClick={() => setOpen(false)}
                aria-label="Notification preferences"
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Loading…
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                You are all caught up.
              </p>
            ) : (
              items.map((item) => {
                const { text } = describeNotification(item)
                const unread = !item.read_at
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleClickItem(item)}
                    className={cn(
                      'flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-muted/60',
                      unread && 'bg-primary/5',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        unread ? 'bg-primary' : 'bg-transparent',
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm leading-snug text-foreground', unread && 'font-medium')}>
                        {text}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDate(item.created_at)}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="border-t border-border bg-muted/30 px-4 py-2 text-center">
            <Link
              href={ROUTES.dashboardNotifications}
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-primary hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
