'use client'

import { useState } from 'react'
import { Bookmark, Check, Heart, MessageCircle, Share2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCompactNumber } from '@/utils/format'

interface ArticleEngagementBarProps {
  initialLikes: number
  initialComments: number
  initialBookmarks: number
  liked?: boolean
  bookmarked?: boolean
  onToggleLike?: () => void
  onToggleBookmark?: () => void
  className?: string
}

export function ArticleEngagementBar({
  initialLikes,
  initialComments,
  initialBookmarks,
  liked: controlledLiked,
  bookmarked: controlledBookmarked,
  onToggleLike,
  onToggleBookmark,
  className,
}: ArticleEngagementBarProps) {
  const [internalLiked, setInternalLiked] = useState(false)
  const [internalBookmarked, setInternalBookmarked] = useState(false)
  const [copied, setCopied] = useState(false)

  const liked = controlledLiked ?? internalLiked
  const bookmarked = controlledBookmarked ?? internalBookmarked

  function handleLike() {
    if (onToggleLike) {
      onToggleLike()
    } else {
      setInternalLiked((prev) => !prev)
    }
  }

  function handleBookmark() {
    if (onToggleBookmark) {
      onToggleBookmark()
    } else {
      setInternalBookmarked((prev) => !prev)
    }
  }

  function handleShare() {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).catch(() => {})
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-4 py-2.5',
        className,
      )}
    >
      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={handleLike}
          aria-pressed={liked}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer',
            liked
              ? 'bg-destructive/10 text-destructive'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Heart className={cn('h-4 w-4', liked && 'fill-current')} aria-hidden="true" />
          <span className="tabular-nums">
            {formatCompactNumber(initialLikes + (liked ? 1 : 0))}
          </span>
        </button>

        <span className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span className="tabular-nums">{formatCompactNumber(initialComments)}</span>
        </span>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={handleBookmark}
          aria-pressed={bookmarked}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer',
            bookmarked
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Bookmark className={cn('h-4 w-4', bookmarked && 'fill-current')} aria-hidden="true" />
          <span className="hidden sm:inline">{bookmarked ? 'Saved' : 'Bookmark'}</span>
          <span className="tabular-nums text-xs">
            ({formatCompactNumber(initialBookmarks + (bookmarked ? 1 : 0))})
          </span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-success" aria-hidden="true" />
              <span className="hidden sm:inline text-success">Copied</span>
            </>
          ) : (
            <>
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Share</span>
            </>
          )}
        </button>
      </div>
    </div>
  )
}
