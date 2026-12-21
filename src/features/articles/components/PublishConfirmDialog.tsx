'use client'

import { useState } from 'react'
import { CalendarClock, Loader2, Send, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import type { ArticleVisibility } from '@/types/database.types'

export type PublishDialogMode = 'publish' | 'schedule' | 'submit_review' | 'approve' | 'request_changes'

interface PublishConfirmDialogProps {
  open: boolean
  mode: PublishDialogMode
  title: string
  slug: string
  visibility: ArticleVisibility
  publicationName: string | null
  initialScheduledAt?: string | null
  loading?: boolean
  error?: string | null
  onConfirm: (options: {
    mode: PublishDialogMode
    visibility: ArticleVisibility
    scheduledAt?: string
    reviewNote?: string
  }) => void
  onCancel: () => void
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) {
    const d = new Date(Date.now() + 60 * 60 * 1000)
    d.setMinutes(0, 0, 0)
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function PublishConfirmDialog({
  open,
  mode: initialMode,
  title,
  slug,
  visibility: initialVisibility,
  publicationName,
  initialScheduledAt,
  loading = false,
  error,
  onConfirm,
  onCancel,
}: PublishConfirmDialogProps) {
  const [mode, setMode] = useState<PublishDialogMode>(initialMode)
  const [visibility, setVisibility] = useState<ArticleVisibility>(initialVisibility)
  const [scheduledLocal, setScheduledLocal] = useState(() => toDatetimeLocalValue(initialScheduledAt))
  const [reviewNote, setReviewNote] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  if (!open) return null

  const canSwitchPublishSchedule = mode === 'publish' || mode === 'schedule'

  function handleConfirm() {
    setLocalError(null)
    if (mode === 'schedule') {
      if (!scheduledLocal) {
        setLocalError('Choose a future date and time to schedule publishing.')
        return
      }
      const parsed = new Date(scheduledLocal)
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now() + 30_000) {
        setLocalError('Scheduled date and time must be in the future.')
        return
      }
      onConfirm({ mode, visibility, scheduledAt: parsed.toISOString() })
      return
    }

    if (mode === 'request_changes') {
      onConfirm({ mode, visibility, reviewNote: reviewNote.trim() })
      return
    }

    onConfirm({ mode, visibility })
  }

  const heading =
    mode === 'publish'
      ? 'Publish article'
      : mode === 'schedule'
        ? 'Schedule publication'
        : mode === 'submit_review'
          ? 'Submit for review'
          : mode === 'approve'
            ? 'Approve & publish'
            : 'Request changes'

  const confirmLabel =
    mode === 'publish'
      ? 'Publish now'
      : mode === 'schedule'
        ? 'Schedule article'
        : mode === 'submit_review'
          ? 'Submit for review'
          : mode === 'approve'
            ? 'Approve & publish'
            : 'Return to draft'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!loading) onCancel()
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="publish-dialog-title" className="text-lg font-semibold text-foreground">
              {heading}
            </h2>
            <p className="text-xs text-muted-foreground">
              Confirm your settings before continuing.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(error || localError) && (
          <AuthStatusAlert variant="error" message={localError ?? error ?? ''} />
        )}

        {/* Summary */}
        <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2 text-xs">
          <p className="font-semibold text-foreground truncate">{title || 'Untitled draft'}</p>
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span className="truncate font-mono">/{slug}</span>
            <Badge variant="outline">{publicationName ?? 'Personal blog'}</Badge>
          </div>
        </div>

        {/* Publish vs Schedule toggle */}
        {canSwitchPublishSchedule && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('publish')}
              className={
                mode === 'publish'
                  ? 'flex items-center justify-center gap-1.5 rounded-lg border border-primary bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground cursor-pointer'
                  : 'flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted cursor-pointer'
              }
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Publish now
            </button>
            <button
              type="button"
              onClick={() => setMode('schedule')}
              className={
                mode === 'schedule'
                  ? 'flex items-center justify-center gap-1.5 rounded-lg border border-primary bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground cursor-pointer'
                  : 'flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted cursor-pointer'
              }
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              Schedule
            </button>
          </div>
        )}

        {/* Visibility */}
        {(mode === 'publish' || mode === 'schedule' || mode === 'approve') && (
          <div className="space-y-1.5">
            <label htmlFor="publish-visibility" className="text-xs font-medium text-foreground">
              Visibility
            </label>
            <select
              id="publish-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as ArticleVisibility)}
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="public">Public (visible in feeds and discovery)</option>
              <option value="unlisted">Unlisted (hidden from public discovery)</option>
            </select>
          </div>
        )}

        {/* Scheduled datetime */}
        {mode === 'schedule' && (
          <div className="space-y-1.5">
            <label htmlFor="publish-schedule-at" className="text-xs font-medium text-foreground">
              Publish date &amp; time (local time)
            </label>
            <Input
              id="publish-schedule-at"
              type="datetime-local"
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Published automatically by the server-side Supabase Cron job when the scheduled time arrives.
            </p>
          </div>
        )}

        {/* Request changes feedback */}
        {mode === 'request_changes' && (
          <div className="space-y-1.5">
            <label htmlFor="review-note" className="text-xs font-medium text-foreground">
              Review feedback for the author
            </label>
            <Textarea
              id="review-note"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Explain what needs to be updated before publishing..."
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="outline" disabled={loading} onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={loading} onClick={handleConfirm}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
