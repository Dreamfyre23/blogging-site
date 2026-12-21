import Link from 'next/link'
import { topicExplorePath } from '@/lib/routes'
import type { Topic } from '@/types'
import { cn } from '@/lib/utils'

interface TopicNavProps {
  topics: Topic[]
  activeSlug?: string
  onSelect?: (slug: string | undefined) => void
  className?: string
}

export function TopicNav({ topics, activeSlug, onSelect, className }: TopicNavProps) {
  const pillClass = (active: boolean) =>
    cn(
      'inline-flex shrink-0 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
      active
        ? 'border-primary bg-primary text-primary-foreground'
        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:bg-muted/60 hover:text-foreground',
    )

  if (onSelect) {
    return (
      <nav aria-label="Topics" className={cn('flex items-center gap-2 overflow-x-auto no-scrollbar pb-1', className)}>
        <button type="button" onClick={() => onSelect(undefined)} className={pillClass(!activeSlug)}>
          All topics
        </button>
        {topics.map((topic) => (
          <button
            key={topic.slug}
            type="button"
            onClick={() => onSelect(topic.slug)}
            className={pillClass(activeSlug === topic.slug)}
          >
            {topic.name}
          </button>
        ))}
      </nav>
    )
  }

  return (
    <nav aria-label="Topics" className={cn('flex items-center gap-2 overflow-x-auto no-scrollbar pb-1', className)}>
      <Link href="/explore" className={pillClass(!activeSlug)}>
        All topics
      </Link>
      {topics.map((topic) => (
        <Link
          key={topic.slug}
          href={topicExplorePath(topic.slug)}
          className={pillClass(activeSlug === topic.slug)}
        >
          {topic.name}
        </Link>
      ))}
    </nav>
  )
}
