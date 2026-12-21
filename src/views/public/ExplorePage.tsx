'use client'

import { useMemo, useState } from 'react'
import { FileSearch } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArticleCard } from '@/components/articles/ArticleCard'
import { PublicationCard } from '@/components/publications/PublicationCard'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { TopicNav } from '@/components/navigation/TopicNav'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, type TabItem } from '@/components/ui/tabs'
import { PUBLISHED_ARTICLES, PUBLICATIONS, TOPICS } from '@/data'

type SortKey = 'latest' | 'trending' | 'popular'

const sortTabs: TabItem<SortKey>[] = [
  { value: 'latest', label: 'Latest' },
  { value: 'trending', label: 'Trending' },
  { value: 'popular', label: 'Most liked' },
]

export function ExplorePage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const activeTopic = searchParams.get('topic') ?? undefined
  const [sortBy, setSortBy] = useState<SortKey>('latest')

  function handleSelectTopic(slug: string | undefined) {
    if (slug) {
      router.push(`/explore?topic=${encodeURIComponent(slug)}`)
    } else {
      router.push('/explore')
    }
  }

  const filteredArticles = useMemo(() => {
    const base = activeTopic
      ? PUBLISHED_ARTICLES.filter((article) =>
          article.tags.some(
            (tag) => tag.toLowerCase().replace(/\s+/g, '-') === activeTopic,
          ),
        )
      : PUBLISHED_ARTICLES

    if (sortBy === 'trending') {
      return [...base].sort((a, b) => b.viewsCount - a.viewsCount)
    }
    if (sortBy === 'popular') {
      return [...base].sort((a, b) => b.likesCount - a.likesCount)
    }
    return [...base].sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    )
  }, [activeTopic, sortBy])

  const currentTopic = TOPICS.find((topic) => topic.slug === activeTopic)

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title={currentTopic ? currentTopic.name : 'Explore'}
        description={
          currentTopic
            ? currentTopic.description
            : 'Discover articles, topics, and independent publications from across the community.'
        }
      />

      <section id="topics" className="space-y-4">
        <TopicNav topics={TOPICS} activeSlug={activeTopic} onSelect={handleSelectTopic} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TOPICS.map((topic) => {
            const active = topic.slug === activeTopic
            return (
              <button
                key={topic.slug}
                type="button"
                onClick={() => handleSelectTopic(active ? undefined : topic.slug)}
                className="text-left cursor-pointer"
              >
                <Card
                  className={
                    active
                      ? 'h-full border-primary bg-accent/50 p-4'
                      : 'h-full p-4 transition-colors hover:border-primary/40 hover:bg-muted/40'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{topic.name}</h3>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {topic.articlesCount}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {topic.description}
                  </p>
                </Card>
              </button>
            )
          })}
        </div>
      </section>

      <section className="space-y-5">
        <Tabs items={sortTabs} value={sortBy} onChange={setSortBy} />

        {filteredArticles.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredArticles.map((article) => (
              <ArticleCard key={article.id} article={article} variant="featured" />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FileSearch}
            title="No articles found for this topic"
            description="Try selecting a different topic or clearing the filter to browse all articles."
            action={
              <Button variant="outline" onClick={() => handleSelectTopic(undefined)}>
                Show all articles
              </Button>
            }
          />
        )}
      </section>

      <section className="space-y-5 pt-4">
        <h2 className="text-xl font-bold tracking-tight">Featured publications</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {PUBLICATIONS.map((publication) => (
            <PublicationCard key={publication.id} publication={publication} />
          ))}
        </div>
      </section>
    </div>
  )
}
