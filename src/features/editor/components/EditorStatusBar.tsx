import { Clock, FileText, Hash } from 'lucide-react'
import type { EditorStats } from '@/features/editor/types'
import { formatReadingTime } from '@/utils/format'

interface EditorStatusBarProps {
  stats: EditorStats
}

export function EditorStatusBar({ stats }: EditorStatusBarProps) {
  return (
    <footer className="sticky bottom-0 z-10 border-t border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex h-10 max-w-6xl items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:px-6 tabular-nums">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <strong className="font-medium text-foreground">{stats.words}</strong> words
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            <strong className="font-medium text-foreground">{stats.characters}</strong> characters
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatReadingTime(stats.readingTimeMinutes)}
          </span>
        </div>
        <span className="hidden sm:inline text-[11px]">
          Type <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px]">/</kbd> to insert blocks
        </span>
      </div>
    </footer>
  )
}
