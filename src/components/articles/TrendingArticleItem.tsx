import Link from 'next/link'
import { articlePath } from '@/lib/routes'
import { getAuthorById } from '@/data'
import { formatCompactNumber, formatReadingTime } from '@/utils/format'
import type { Article } from '@/types'

interface TrendingArticleItemProps {
  article: Article
  rank: number
}

export function TrendingArticleItem({ article, rank }: TrendingArticleItemProps) {
  const author = getAuthorById(article.authorId)
  if (!author) return null

  return (
    <Link
      href={articlePath(author.username, article.slug)}
      className="group flex items-start gap-3 rounded-lg p-2 -mx-2 transition-colors hover:bg-muted/70"
    >
      <span className="w-6 shrink-0 text-lg font-bold leading-none text-muted-foreground/50 tabular-nums">
        {String(rank).padStart(2, '0')}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <h4 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
          {article.title}
        </h4>
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span>{author.name}</span>
          <span aria-hidden="true">·</span>
          <span>{formatReadingTime(article.readingTimeMinutes)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatCompactNumber(article.viewsCount)} views</span>
        </div>
      </div>
    </Link>
  )
}
