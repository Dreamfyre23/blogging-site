import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, BookOpen, PenSquare, Search, Sparkles, TrendingUp, Users } from 'lucide-react'
import { PublicArticleCard } from '@/components/articles/PublicArticleCard'
import { EmptyState } from '@/components/common/EmptyState'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { APP_CONFIG } from '@/config/app'
import { articleCanonicalPath, getHomepageData } from '@/lib/publicQueries'
import { absoluteUrl } from '@/lib/site'
import { authorPath, publicationPath, ROUTES } from '@/lib/routes'
import { formatReadingTime } from '@/utils/format'

export const revalidate = 60

export const metadata: Metadata = {
  title: { absolute: `${APP_CONFIG.name} — Engineering stories & publications` },
  description: APP_CONFIG.tagline,
  alternates: { canonical: absoluteUrl('/') },
}

export default async function Page() {
  const { featured, latest, trending, publications, authors, tags } = await getHomepageData()

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8">
      {/* Topic navigation + search entry */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Topics" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <Link
            href={ROUTES.search}
            className="inline-flex shrink-0 items-center rounded-full border border-primary bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground"
          >
            All articles
          </Link>
          {tags.map((tag) => (
            <Link
              key={tag.id}
              href={`/search?tag=${encodeURIComponent(tag.slug)}`}
              className="inline-flex shrink-0 items-center rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {tag.name}
            </Link>
          ))}
        </nav>

        <Link
          href={ROUTES.search}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-input bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          Search articles...
        </Link>
      </div>

      {/* Empty platform state if nothing is published yet */}
      {latest.length === 0 ? (
        <section className="space-y-8">
          <EmptyState
            icon={PenSquare}
            title="No published articles yet"
            description="Be the first to publish a story! Sign in, open the rich-text editor, and share your first article with the community."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Link href={ROUTES.signup} className={buttonVariants()}>
                  Get started
                </Link>
                <Link
                  href={`${ROUTES.dashboardArticles}/new`}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Write an article
                </Link>
              </div>
            }
          />
        </section>
      ) : (
        <>
          {/* Featured articles */}
          <section aria-labelledby="featured-heading">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                <h1 id="featured-heading" className="text-xl font-bold tracking-tight sm:text-2xl">
                  Featured articles
                </h1>
              </div>
              <Link
                href={ROUTES.search}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Browse all
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {featured.map((article) => (
                <PublicArticleCard key={article.id} article={article} variant="featured" />
              ))}
            </div>
          </section>

          {/* Latest feed + sidebar */}
          <div className="grid gap-10 lg:grid-cols-12">
            <section aria-labelledby="latest-heading" className="space-y-5 lg:col-span-8">
              <h2 id="latest-heading" className="text-xl font-bold tracking-tight">
                Latest articles
              </h2>
              <div className="space-y-4">
                {latest.map((article) => (
                  <PublicArticleCard key={article.id} article={article} />
                ))}
              </div>
            </section>

            <aside className="space-y-6 lg:col-span-4">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle>Trending</CardTitle>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Recent activity fallback while reader analytics are not yet enabled.
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {trending.map((article, idx) => (
                    <Link
                      key={article.id}
                      href={articleCanonicalPath(article)}
                      className="group flex items-start gap-3 rounded-lg p-1.5 -mx-1.5 hover:bg-muted/60 transition-colors"
                    >
                      <span className="w-6 shrink-0 text-base font-bold text-muted-foreground/50 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground group-hover:text-primary">
                          {article.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {article.author.display_name} · {formatReadingTime(article.readingTimeMinutes)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </CardContent>
              </Card>

              {authors.length > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle>Authors</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {authors.map((author) => (
                      <Link
                        key={author.id}
                        href={authorPath(author.username)}
                        className="flex items-center gap-3 group"
                      >
                        <Avatar
                          name={author.display_name}
                          src={author.avatar_url ?? undefined}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                            {author.display_name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">@{author.username}</p>
                        </div>
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}
            </aside>
          </div>
        </>
      )}

      {/* Publications */}
      {publications.length > 0 && (
        <section aria-labelledby="pubs-heading" className="space-y-5 border-t border-border pt-10">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="pubs-heading" className="text-xl font-bold tracking-tight">
              Publications
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {publications.map((pub) => (
              <Link key={pub.id} href={publicationPath(pub.slug)}>
                <Card className="h-full overflow-hidden transition-all hover:border-primary/30 hover:shadow-xs">
                  <div className="h-20 bg-gradient-to-br from-primary/15 via-accent to-secondary overflow-hidden">
                    {pub.cover_image_url && (
                      <img src={pub.cover_image_url} alt="" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="p-5 pt-0">
                    <div className="relative z-10 -mt-5 mb-2.5 flex items-center justify-between">
                      {pub.logo_url ? (
                        <img
                          src={pub.logo_url}
                          alt={pub.name}
                          className="h-10 w-10 rounded-lg border-2 border-card bg-muted object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-card bg-primary text-xs font-bold text-primary-foreground">
                          {pub.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <Badge variant="outline">Publication</Badge>
                    </div>
                    <h3 className="font-semibold text-foreground">{pub.name}</h3>
                    {pub.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {pub.description}
                      </p>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
