'use client'

import { useEffect, useState } from 'react'
import { Bell, Loader2 } from 'lucide-react'
import { useToast } from '@/components/feedback/useToast'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '@/features/engagement/services/engagementService'
import type { NotificationPreferences } from '@/features/engagement/types'

type PrefKey = keyof Pick<
  NotificationPreferences,
  | 'follow_author'
  | 'article_reaction'
  | 'article_comment'
  | 'comment_reply'
  | 'comment_reaction'
  | 'followed_publish'
>

const PREF_OPTIONS: { key: PrefKey; label: string; description: string }[] = [
  {
    key: 'follow_author',
    label: 'New followers',
    description: 'Notify when someone starts following your author profile.',
  },
  {
    key: 'article_reaction',
    label: 'Article reactions',
    description: 'Notify when readers like or clap for your published articles.',
  },
  {
    key: 'article_comment',
    label: 'Comments on my articles',
    description: 'Notify when someone posts a comment on one of your articles.',
  },
  {
    key: 'comment_reply',
    label: 'Comment replies',
    description: 'Notify when someone replies to one of your comments.',
  },
  {
    key: 'comment_reaction',
    label: 'Comment reactions',
    description: 'Notify when someone reacts to your comment.',
  },
  {
    key: 'followed_publish',
    label: 'New articles from followed authors & publications',
    description: 'Notify when an author or publication you follow publishes a new public article.',
  },
]

export function NotificationPreferencesCard() {
  const { notify } = useToast()
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<PrefKey | null>(null)

  useEffect(() => {
    let cancelled = false
    getNotificationPreferences()
      .then((res) => {
        if (!cancelled) setPrefs(res)
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleToggle(key: PrefKey) {
    if (!prefs || savingKey) return
    const prevVal = prefs[key]
    const nextVal = !prevVal
    setPrefs({ ...prefs, [key]: nextVal })
    setSavingKey(key)
    try {
      const updated = await updateNotificationPreferences({ [key]: nextVal })
      setPrefs(updated)
      notify({ title: 'Notification preference saved', variant: 'success' })
    } catch (err) {
      setPrefs({ ...prefs, [key]: prevVal })
      notify({
        title: 'Could not save preference',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
          <CardTitle className="text-base">In-App Notifications</CardTitle>
        </div>
        <CardDescription>
          Choose which activity types generate notifications in your workspace.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading || !prefs ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading notification preferences…
          </div>
        ) : (
          <div className="divide-y divide-border">
            {PREF_OPTIONS.map((opt) => (
              <label
                key={opt.key}
                className="flex cursor-pointer items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{opt.label}</p>
                  <p className="text-xs text-muted-foreground">{opt.description}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[opt.key]}
                  disabled={savingKey === opt.key}
                  onChange={() => handleToggle(opt.key)}
                  className="mt-1 h-4 w-4 accent-primary"
                />
              </label>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
