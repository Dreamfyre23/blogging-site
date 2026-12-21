import { ArrowRight, Sparkles, TrendingUp } from 'lucide-react'
import Link from 'next/link'
import { ArticleCard } from '@/components/articles/ArticleCard'
import { TrendingArticleItem } from '@/components/articles/TrendingArticleItem'
import { PublicationCard } from '@/components/publications/PublicationCard'
import { TopicNav } from '@/components/navigation/TopicNav'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { ROUTES, topicExplorePath } from '@/lib/routes'
import { PUBLISHED_ARTICLES, PUBLICATIONS, TOPICS } from '@/data'
import { cn } from '@/lib/utils'

export function HomePage() {
  const featuredArticles = PUBLISHED_ARTICLES.filter((article) => article.featured)
  const trendingArticles = PUBLISHED_ARTICLES.filter((article) => article.trending).slice(0, 4)
  const latestArticles = [...PUBLISHED_ARTICLES].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  )

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Topic navigation strip */}
      <div className="mb-8 border-b border-border pb-4">
        <TopicNav topics={TOPICS} />
      </div>

      {/* Featured articles */}
      <section aria-labelledby="featured-heading" className="mb-12">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <h1 id="featured-heading" className="text-xl font-bold tracking-tight sm:text-2xl">
              Featured articles
            </h1>
          </div>
          <Link
            href={ROUTES.explore}
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'text-muted-foreground')}
          >
            Explore all
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {featuredArticles.map((article) => (
            <ArticleCard key={article.id} article={article} variant="featured" />
          ))}
        </div>
      </section>

      {/* Main feed + sidebar */}
      <div className="grid gap-10 lg:grid-cols-12">
        <section aria-labelledby="latest-heading" className="space-y-5 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 id="latest-heading" className="text-xl font-bold tracking-tight">
              Latest articles
            </h2>
            <span className="text-xs text-muted-foreground">
              {latestArticles.length} stories
            </span>
          </div>
          <div className="space-y-4">
            {latestArticles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        </section>

        <aside className="space-y-6 lg:col-span-4">
          {/* Trending */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle>Trending</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {trendingArticles.map((article, index) => (
                <div key={article.id}>
                  <TrendingArticleItem article={article} rank={index + 1} />
                  {index < trendingArticles.length - 1 && <Separator className="mt-2" />}
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Recommended topics */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Recommended topics</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {TOPICS.map((topic) => (
                  <Link
                    key={topic.slug}
                    href={topicExplorePath(topic.slug)}
                    className="rounded-full border border-border bg-muted/40 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground"
                  >
                    {topic.name}
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* CTA card */}
          <Card className="bg-accent/55 border-primary/15">
            <CardContent className="p-5 space-y-3">
              <h3 className="text-base font-semibold text-foreground">
                Start your own publication
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Publish technical articles under your own handle, organize collaborative publications, and automate posts via REST API.
              </p>
              <div className="flex gap-2 pt-1">
                <Link href={ROUTES.signup} className={buttonVariants({ size: 'sm' })}>
                  Get started
                </Link>
                <Link
                  href={ROUTES.dashboard}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  Open dashboard
                </Link>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Featured publications */}
      <section aria-labelledby="publications-heading" className="mt-14 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="publications-heading" className="text-xl font-bold tracking-tight">
              Publications to follow
            </h2>
            <p className="text-sm text-muted-foreground">
              Independent editorial spaces powered by writers and engineering teams.
            </p>
          </div>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {PUBLICATIONS.map((publication) => (
            <PublicationCard key={publication.id} publication={publication} />
          ))}
        </div>
      </section>
    </div>
  )
}
