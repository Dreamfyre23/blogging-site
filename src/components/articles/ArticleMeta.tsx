import Link from 'next/link'
import { Avatar } from '@/components/ui/avatar'
import { authorPath, publicationPath } from '@/lib/routes'
import { formatDate, formatReadingTime } from '@/utils/format'
import type { Author, Publication } from '@/types'
import { cn } from '@/lib/utils'

interface ArticleMetaProps {
  author: Author
  publication?: Publication
  publishedAt: string
  readingTimeMinutes: number
  size?: 'sm' | 'md'
  className?: string
}

export function ArticleMeta({
  author,
  publication,
  publishedAt,
  readingTimeMinutes,
  size = 'sm',
  className,
}: ArticleMetaProps) {
  return (
    <div className={cn('flex items-center gap-2.5 text-muted-foreground', className)}>
      <Link href={authorPath(author.username)} className="shrink-0">
        <Avatar
          name={author.name}
          src={author.avatarUrl}
          color={author.avatarColor}
          size={size === 'md' ? 'md' : 'sm'}
        />
      </Link>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-snug">
          <Link
            href={authorPath(author.username)}
            className="font-medium text-foreground transition-colors hover:text-primary"
          >
            {author.name}
          </Link>
          <span className="text-xs text-muted-foreground">@{author.username}</span>
          {publication && (
            <>
              <span aria-hidden="true" className="text-muted-foreground/60">
                in
              </span>
              <Link
                href={publicationPath(publication.slug)}
                className="font-medium text-foreground/90 transition-colors hover:text-primary"
              >
                {publication.name}
              </Link>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <time dateTime={publishedAt}>{formatDate(publishedAt)}</time>
          <span aria-hidden="true">·</span>
          <span>{formatReadingTime(readingTimeMinutes)}</span>
        </div>
      </div>
    </div>
  )
}
