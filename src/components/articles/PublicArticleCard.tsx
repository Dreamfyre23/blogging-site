import Image from 'next/image'
import Link from 'next/link'
import { ArticleCoverPlaceholder } from '@/components/articles/ArticleCoverPlaceholder'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { BookmarkButton } from '@/features/engagement/components/BookmarkButton'
import { articleCanonicalPath, type PublicArticleCardData } from '@/lib/publicArticleTypes'
import { authorPath, publicationPath } from '@/lib/routes'
import { formatDate, formatReadingTime } from '@/utils/format'
import { cn } from '@/lib/utils'

interface PublicArticleCardProps {
  article: PublicArticleCardData
  variant?: 'default' | 'featured'
  className?: string
}

export function PublicArticleCard({
  article,
  variant = 'default',
  className,
}: PublicArticleCardProps) {
  const href = articleCanonicalPath(article)

  if (variant === 'featured') {
    return (
      <article
        className={cn(
          'group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-all hover:border-primary/30 hover:shadow-sm',
          className,
        )}
      >
        <Link href={href} className="relative block aspect-[16/9] overflow-hidden bg-muted">
          {article.cover_image_url ? (
            <Image
              src={article.cover_image_url}
              alt={article.title}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <ArticleCoverPlaceholder className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]" />
          )}
        </Link>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link href={authorPath(article.author.username)} className="shrink-0">
              <Avatar
                name={article.author.display_name}
                src={article.author.avatar_url ?? undefined}
                size="xs"
              />
            </Link>
            <div className="min-w-0 truncate">
              <Link
                href={authorPath(article.author.username)}
                className="font-medium text-foreground hover:text-primary"
              >
                {article.author.display_name}
              </Link>
              {article.publication && (
                <>
                  <span className="mx-1">in</span>
                  <Link
                    href={publicationPath(article.publication.slug)}
                    className="font-medium text-foreground/90 hover:text-primary"
                  >
                    {article.publication.name}
                  </Link>
                </>
              )}
            </div>
          </div>

          <Link href={href} className="space-y-2">
            <h2 className="text-lg font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-xl">
              {article.title}
            </h2>
            {article.excerpt && (
              <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {article.excerpt}
              </p>
            )}
          </Link>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap gap-1.5">
              {article.tags.slice(0, 2).map((tag) => (
                <Link key={tag.slug} href={`/search?tag=${encodeURIComponent(tag.slug)}`}>
                  <Badge variant="outline">{tag.name}</Badge>
                </Link>
              ))}
            </div>
            <span>
              {article.published_at ? formatDate(article.published_at) : ''}
              {article.published_at ? ' · ' : ''}
              {formatReadingTime(article.readingTimeMinutes)}
            </span>
            <BookmarkButton articleId={article.id} compact />
          </div>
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
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link href={authorPath(article.author.username)} className="shrink-0">
              <Avatar
                name={article.author.display_name}
                src={article.author.avatar_url ?? undefined}
                size="xs"
              />
            </Link>
            <div className="min-w-0 truncate">
              <Link
                href={authorPath(article.author.username)}
                className="font-medium text-foreground hover:text-primary"
              >
                {article.author.display_name}
              </Link>
              {article.publication && (
                <>
                  <span className="mx-1">in</span>
                  <Link
                    href={publicationPath(article.publication.slug)}
                    className="font-medium text-foreground/90 hover:text-primary"
                  >
                    {article.publication.name}
                  </Link>
                </>
              )}
              {article.published_at && (
                <>
                  <span className="mx-1.5">·</span>
                  <time dateTime={article.published_at}>{formatDate(article.published_at)}</time>
                </>
              )}
              <span className="mx-1.5">·</span>
              <span>{formatReadingTime(article.readingTimeMinutes)}</span>
            </div>
          </div>

          <Link href={href} className="space-y-1.5">
            <h3 className="text-lg font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
              {article.title}
            </h3>
            {article.excerpt && (
              <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {article.excerpt}
              </p>
            )}
          </Link>

          {article.tags.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {article.tags.slice(0, 3).map((tag) => (
                  <Link key={tag.slug} href={`/search?tag=${encodeURIComponent(tag.slug)}`}>
                    <Badge variant="outline">{tag.name}</Badge>
                  </Link>
                ))}
              </div>
              <BookmarkButton articleId={article.id} compact />
            </div>
          )}
          {article.tags.length === 0 && (
            <div className="flex justify-end pt-1">
              <BookmarkButton articleId={article.id} compact />
            </div>
          )}
        </div>

        <Link
          href={href}
          className="relative block aspect-[16/10] w-full shrink-0 overflow-hidden rounded-lg bg-muted sm:w-44 md:w-48"
        >
          {article.cover_image_url ? (
            <Image
              src={article.cover_image_url}
              alt={article.title}
              fill
              sizes="(max-width: 640px) 100vw, 192px"
              className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <ArticleCoverPlaceholder className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]" />
          )}
        </Link>
      </div>
    </article>
  )
}
