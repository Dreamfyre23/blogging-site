import { Bookmark, Heart, MessageCircle } from 'lucide-react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { ArticleMeta } from '@/components/articles/ArticleMeta'
import { articlePath, topicExplorePath } from '@/lib/routes'
import { getAuthorById, getPublicationById } from '@/data'
import { formatCompactNumber, formatReadingTime } from '@/utils/format'
import type { Article } from '@/types'
import { cn } from '@/lib/utils'

interface ArticleCardProps {
  article: Article
  variant?: 'default' | 'featured' | 'compact'
  className?: string
}

export function ArticleCard({ article, variant = 'default', className }: ArticleCardProps) {
  const author = getAuthorById(article.authorId)
  const publication = getPublicationById(article.publicationId)

  if (!author) return null

  const href = articlePath(author.username, article.slug)

  if (variant === 'featured') {
    return (
      <article
        className={cn(
          'group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all hover:border-primary/30 hover:shadow-sm',
          className,
        )}
      >
        <Link href={href} className="block aspect-[16/9] overflow-hidden bg-muted">
          <img
            src={article.coverUrl}
            alt={article.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </Link>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <ArticleMeta
            author={author}
            publication={publication}
            publishedAt={article.publishedAt}
            readingTimeMinutes={article.readingTimeMinutes}
          />
          <div className="space-y-2">
            <Link href={href}>
              <h2 className="text-lg font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-xl">
                {article.title}
              </h2>
            </Link>
            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
              {article.excerpt}
            </p>
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap gap-1.5">
              {article.tags.slice(0, 2).map((tag) => (
                <Link key={tag} href={topicExplorePath(tag.toLowerCase().replace(/\s+/g, '-'))}>
                  <Badge variant="outline">{tag}</Badge>
                </Link>
              ))}
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1" title="Likes">
                <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCompactNumber(article.likesCount)}
              </span>
              <span className="inline-flex items-center gap-1" title="Comments">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCompactNumber(article.commentsCount)}
              </span>
              <span className="inline-flex items-center gap-1" title="Bookmarks">
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCompactNumber(article.bookmarksCount)}
              </span>
            </div>
          </div>
        </div>
      </article>
    )
  }

  if (variant === 'compact') {
    return (
      <article
        className={cn(
          'group flex flex-col gap-2 overflow-hidden rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/30 hover:shadow-xs',
          className,
        )}
      >
        <Link href={href} className="block aspect-[16/9] overflow-hidden rounded-lg bg-muted">
          <img
            src={article.coverUrl}
            alt={article.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>
        <Link href={href} className="pt-1">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
            {article.title}
          </h3>
        </Link>
        <div className="mt-auto flex items-center justify-between pt-2 text-xs text-muted-foreground">
          <span className="truncate font-medium text-foreground/80">{author.name}</span>
          <span className="shrink-0">{formatReadingTime(article.readingTimeMinutes)}</span>
        </div>
      </article>
    )
  }

  return (
    <article
      className={cn(
        'group rounded-xl border border-border bg-card p-5 transition-all hover:border-primary/30 hover:shadow-xs',
        className,
      )}
    >
      <div className="flex flex-col-reverse gap-5 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <ArticleMeta
            author={author}
            publication={publication}
            publishedAt={article.publishedAt}
            readingTimeMinutes={article.readingTimeMinutes}
          />
          <div className="space-y-1.5">
            <Link href={href}>
              <h3 className="text-lg font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
                {article.title}
              </h3>
            </Link>
            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
              {article.excerpt}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {article.tags.slice(0, 3).map((tag) => (
                <Link key={tag} href={topicExplorePath(tag.toLowerCase().replace(/\s+/g, '-'))}>
                  <Badge variant="outline">{tag}</Badge>
                </Link>
              ))}
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
              <span className="inline-flex items-center gap-1" title="Likes">
                <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCompactNumber(article.likesCount)}
              </span>
              <span className="inline-flex items-center gap-1" title="Comments">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCompactNumber(article.commentsCount)}
              </span>
              <span className="inline-flex items-center gap-1" title="Bookmarks">
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                {formatCompactNumber(article.bookmarksCount)}
              </span>
            </div>
          </div>
        </div>
        <Link
          href={href}
          className="block aspect-[16/10] w-full shrink-0 overflow-hidden rounded-lg bg-muted sm:w-44 md:w-48"
        >
          <img
            src={article.coverUrl}
            alt={article.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>
      </div>
    </article>
  )
}
