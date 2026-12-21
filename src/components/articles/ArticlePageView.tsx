import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { BookOpen, ChevronRight, Clock, Globe, List } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { PublicArticleCard } from '@/components/articles/PublicArticleCard'
import { ArticleReactionsBar } from '@/features/engagement/components/ArticleReactionsBar'
import { CommentsSection } from '@/features/engagement/components/CommentsSection'
import { AuthorFollowControls } from '@/features/engagement/components/FollowAuthorButton'
import { ReadingHistoryTracker } from '@/features/engagement/components/ReadingHistoryTracker'
import {
  articleCanonicalPath,
  type FullPublicArticle,
  type PublicArticleCardData,
} from '@/lib/publicQueries'
import { extractTocFromTiptapJson, RenderTiptapJson } from '@/lib/renderTiptapJson'
import { absoluteUrl } from '@/lib/site'
import { authorPath, publicationPath, ROUTES } from '@/lib/routes'
import { formatDate, formatReadingTime } from '@/utils/format'

export function buildArticleMetadata(article: FullPublicArticle): Metadata {
  const canonicalPath = articleCanonicalPath(article)
  const canonical = article.canonical_url || absoluteUrl(canonicalPath)
  const title = article.seo_title || article.title
  const description =
    article.seo_description || article.excerpt || `Written by ${article.author.display_name}.`

  return {
    title,
    description,
    alternates: { canonical },
    robots:
      article.visibility === 'unlisted'
        ? { index: false, follow: false }
        : { index: true, follow: true },
    openGraph: {
      type: 'article',
      title,
      description,
      url: canonical,
      publishedTime: article.published_at ?? undefined,
      modifiedTime: article.updated_at,
      authors: [article.author.display_name],
      images: article.cover_image_url ? [{ url: article.cover_image_url }] : undefined,
    },
    twitter: {
      card: article.cover_image_url ? 'summary_large_image' : 'summary',
      title,
      description,
      images: article.cover_image_url ? [article.cover_image_url] : undefined,
    },
  }
}

export function ArticlePageView({
  article,
  related,
}: {
  article: FullPublicArticle
  related: PublicArticleCardData[]
}) {
  const toc = extractTocFromTiptapJson(article.content)
  const canonicalPath = articleCanonicalPath(article)
  const canonical = article.canonical_url || absoluteUrl(canonicalPath)

  const breadcrumbItems = [
    { name: 'Home', url: absoluteUrl('/') },
    article.publication
      ? { name: article.publication.name, url: absoluteUrl(publicationPath(article.publication.slug)) }
      : { name: article.author.display_name, url: absoluteUrl(authorPath(article.author.username)) },
    { name: article.title, url: canonical },
  ]

  const jsonLd: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: article.title,
      description: article.seo_description || article.excerpt || undefined,
      image: article.cover_image_url ? [article.cover_image_url] : undefined,
      datePublished: article.published_at ?? undefined,
      dateModified: article.updated_at || article.published_at || undefined,
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      author: {
        '@type': 'Person',
        name: article.author.display_name,
        url: absoluteUrl(authorPath(article.author.username)),
        ...(article.author.avatar_url ? { image: article.author.avatar_url } : {}),
      },
      ...(article.publication
        ? {
            publisher: {
              '@type': 'Organization',
              name: article.publication.name,
              url: absoluteUrl(publicationPath(article.publication.slug)),
              ...(article.publication.logo_url ? { logo: article.publication.logo_url } : {}),
            },
          }
        : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        item: item.url,
      })),
    },
  ]

  const showUpdated =
    article.published_at &&
    article.updated_at &&
    Math.abs(new Date(article.updated_at).getTime() - new Date(article.published_at).getTime()) >
      60 * 60 * 1000

  return (
    <article className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <ReadingHistoryTracker articleId={article.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumbs */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
      >
        <Link href={ROUTES.home} className="hover:text-foreground transition-colors">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        {article.publication ? (
          <Link
            href={publicationPath(article.publication.slug)}
            className="hover:text-foreground transition-colors"
          >
            {article.publication.name}
          </Link>
        ) : (
          <Link
            href={authorPath(article.author.username)}
            className="hover:text-foreground transition-colors"
          >
            {article.author.display_name}
          </Link>
        )}
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="truncate max-w-[260px] text-foreground">{article.title}</span>
      </nav>

      {article.visibility === 'unlisted' && (
        <div className="mb-6 rounded-xl border border-warning/30 bg-warning-muted px-4 py-2.5 text-xs font-medium text-warning">
          This article is unlisted and excluded from public feeds, search, and sitemaps.
        </div>
      )}

      {/* Cover Image */}
      {article.cover_image_url && (
        <div className="relative mb-8 aspect-[16/9] max-h-[520px] w-full overflow-hidden rounded-2xl border border-border bg-muted">
          <Image
            src={article.cover_image_url}
            alt={article.title}
            fill
            priority
            sizes="(max-width: 1152px) 100vw, 1152px"
            className="object-cover"
          />
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8 lg:col-start-1">
          {/* Header */}
          <header className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {article.publication && (
                <Link
                  href={publicationPath(article.publication.slug)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-accent"
                >
                  <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {article.publication.name}
                </Link>
              )}
              {article.category && (
                <Link href={`/search?category=${encodeURIComponent(article.category.slug)}`}>
                  <Badge variant="secondary">{article.category.name}</Badge>
                </Link>
              )}
            </div>

            <h1 className="text-3xl font-bold leading-[1.2] tracking-tight text-foreground sm:text-4xl">
              {article.title}
            </h1>

            {article.excerpt && (
              <p className="text-lg leading-relaxed text-muted-foreground sm:text-xl">
                {article.excerpt}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href={authorPath(article.author.username)} className="shrink-0">
                <Avatar
                  name={article.author.display_name}
                  src={article.author.avatar_url ?? undefined}
                  size="md"
                />
              </Link>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  <Link
                    href={authorPath(article.author.username)}
                    className="font-semibold text-foreground hover:text-primary"
                  >
                    {article.author.display_name}
                  </Link>
                  <span className="text-xs text-muted-foreground">@{article.author.username}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  {article.published_at && (
                    <time dateTime={article.published_at}>
                      Published {formatDate(article.published_at)}
                    </time>
                  )}
                  {showUpdated && (
                    <>
                      <span aria-hidden="true">·</span>
                      <time dateTime={article.updated_at}>
                        Updated {formatDate(article.updated_at)}
                      </time>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatReadingTime(article.readingTimeMinutes)}
                  </span>
                </div>
              </div>
            </div>
          </header>

          <Separator className="my-8" />

          {/* Semantic SSR HTML body */}
          <RenderTiptapJson content={article.content} />

          {/* Tags */}
          {article.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2">
              {article.tags.map((tag) => (
                <Link key={tag.slug} href={`/search?tag=${encodeURIComponent(tag.slug)}`}>
                  <Badge variant="outline" className="px-3 py-1 text-xs">
                    #{tag.name}
                  </Badge>
                </Link>
              ))}
            </div>
          )}

          {/* Engagement Controls (Likes, Claps, Comments jump, Bookmark, Share) */}
          <div className="mt-8">
            <ArticleReactionsBar articleId={article.id} shareUrl={canonical} />
          </div>

          <Separator className="my-8" />

          {/* Author Bio */}
          <section className="rounded-xl border border-border bg-card p-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Written by
            </p>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <Link href={authorPath(article.author.username)} className="shrink-0">
                  <Avatar
                    name={article.author.display_name}
                    src={article.author.avatar_url ?? undefined}
                    size="lg"
                  />
                </Link>
                <div className="min-w-0 space-y-1.5">
                  <Link
                    href={authorPath(article.author.username)}
                    className="text-base font-semibold text-foreground hover:text-primary"
                  >
                    {article.author.display_name}
                  </Link>
                  <p className="text-xs text-muted-foreground">@{article.author.username}</p>
                  {article.authorBio && (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {article.authorBio}
                    </p>
                  )}
                  {article.authorWebsite && (
                    <a
                      href={article.authorWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-primary hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      {article.authorWebsite.replace(/^https?:\/\//, '')}
                    </a>
                  )}
                </div>
              </div>
              <div className="shrink-0">
                <AuthorFollowControls
                  authorId={article.author.id}
                  authorName={article.author.display_name}
                  compact
                />
              </div>
            </div>
          </section>

          <CommentsSection
            articleId={article.id}
            articleAuthorId={article.author.id}
            publicationId={article.publication?.id ?? null}
          />
        </div>

        {/* Sticky Table of Contents */}
        {toc.length > 0 && (
          <aside className="hidden lg:block lg:col-span-4">
            <nav
              aria-label="Table of contents"
              className="sticky top-24 rounded-xl border border-border bg-muted/25 p-5"
            >
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
                <List className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                On this page
              </div>
              <ul className="space-y-2 text-sm">
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 3 ? 'pl-3.5' : ''}>
                    <a
                      href={`#${item.id}`}
                      className="block leading-snug text-muted-foreground transition-colors hover:text-primary"
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        )}
      </div>

      {/* Related articles */}
      {related.length > 0 && (
        <section className="mt-16 border-t border-border pt-10 space-y-5">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Related articles</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {related.map((item) => (
              <PublicArticleCard key={item.id} article={item} variant="featured" />
            ))}
          </div>
        </section>
      )}
    </article>
  )
}
