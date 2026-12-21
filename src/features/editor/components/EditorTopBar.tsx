'use client'

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  PenLine,
  Save,
  Send,
  SlidersHorizontal,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ARTICLE_STATUS_META } from '@/features/articles/services/publishingService'
import type { SaveStatus } from '@/features/editor/types'
import type { ArticleStatus } from '@/types/database.types'
import { cn } from '@/lib/utils'

interface EditorTopBarProps {
  articleStatus: ArticleStatus
  saveStatus: SaveStatus
  lastSavedAt: string | null
  isPreview: boolean
  canPublish: boolean
  canReview: boolean
  onBack: () => void
  onSaveDraft: () => void
  onTogglePreview: () => void
  onOpenSettings: () => void
  onPrimaryAction: () => void
  onRequestChanges?: () => void
}

export function EditorTopBar({
  articleStatus,
  saveStatus,
  lastSavedAt,
  isPreview,
  canPublish,
  canReview,
  onBack,
  onSaveDraft,
  onTogglePreview,
  onOpenSettings,
  onPrimaryAction,
  onRequestChanges,
}: EditorTopBarProps) {
  const formattedTime = lastSavedAt
    ? new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(
        new Date(lastSavedAt),
      )
    : null

  const statusMeta = ARTICLE_STATUS_META[articleStatus]

  const primaryLabel =
    articleStatus === 'pending_review' && canReview
      ? 'Approve & publish'
      : articleStatus === 'published'
        ? 'Update status'
        : canPublish
          ? 'Publish'
          : articleStatus === 'pending_review'
            ? 'Pending review'
            : 'Submit for review'

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Articles</span>
          </Button>

          <Badge variant={statusMeta.badgeVariant} className="hidden md:inline-flex">
            {statusMeta.label}
          </Badge>

          <div
            role="status"
            aria-live="polite"
            className={cn(
              'flex items-center gap-1.5 text-xs font-medium truncate',
              saveStatus === 'error'
                ? 'text-destructive'
                : saveStatus === 'saved'
                  ? 'text-success'
                  : 'text-muted-foreground',
            )}
          >
            {saveStatus === 'saving' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Saving...</span>
              </>
            )}
            {saveStatus === 'saved' && (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  Saved{formattedTime ? ` · ${formattedTime}` : ''}
                </span>
              </>
            )}
            {saveStatus === 'unsaved' && <span className="hidden sm:inline">Unsaved</span>}
            {saveStatus === 'error' && (
              <>
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Save failed</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            disabled={saveStatus === 'saving'}
            onClick={onSaveDraft}
            title="Save draft"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span className="hidden lg:inline">
              {saveStatus === 'error' ? 'Retry' : 'Save'}
            </span>
          </Button>

          <Button variant="ghost" size="sm" onClick={onTogglePreview} title="Preview">
            {isPreview ? (
              <PenLine className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">{isPreview ? 'Edit' : 'Preview'}</span>
          </Button>

          <Button variant="outline" size="sm" onClick={onOpenSettings} title="Settings">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Settings</span>
          </Button>

          {articleStatus === 'pending_review' && canReview && onRequestChanges && (
            <Button variant="outline" size="sm" onClick={onRequestChanges}>
              Request changes
            </Button>
          )}

          <Button
            size="sm"
            disabled={!canPublish && articleStatus === 'pending_review'}
            onClick={onPrimaryAction}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{primaryLabel}</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
