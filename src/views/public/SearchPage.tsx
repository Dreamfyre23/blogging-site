'use client'

import { useMemo, useState } from 'react'
import { Search as SearchIcon } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArticleCard } from '@/components/articles/ArticleCard'
import { PublicationCard } from '@/components/publications/PublicationCard'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, type TabItem } from '@/components/ui/tabs'
import { AuthorCard } from '@/features/users/components/AuthorCard'
import { topicExplorePath } from '@/lib/routes'
import { AUTHORS, PUBLISHED_ARTICLES, PUBLICATIONS, TOPICS } from '@/data'

type SearchScope = 'articles' | 'authors' | 'publications' | 'topics'

export function SearchPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const initialQuery = searchParams.get('q') ?? ''
  const [query, setQuery] = useState(initialQuery)
  const [scope, setScope] = useState<SearchScope>('articles')

  function handleQueryChange(value: string) {
    setQuery(value)
    if (value.trim()) {
      router.replace(`/search?q=${encodeURIComponent(value)}`)
    } else {
      router.replace('/search')
    }
  }

  const normalized = query.trim().toLowerCase()

  const results = useMemo(() => {
    const articles = normalized
      ? PUBLISHED_ARTICLES.filter(
          (article) =>
            article.title.toLowerCase().includes(normalized) ||
            article.excerpt.toLowerCase().includes(normalized) ||
            article.tags.some((tag) => tag.toLowerCase().includes(normalized)),
        )
      : PUBLISHED_ARTICLES

    const authors = normalized
      ? AUTHORS.filter(
          (author) =>
            author.name.toLowerCase().includes(normalized) ||
            author.username.toLowerCase().includes(normalized) ||
            author.bio.toLowerCase().includes(normalized),
        )
      : AUTHORS

    const publications = normalized
      ? PUBLICATIONS.filter(
          (pub) =>
            pub.name.toLowerCase().includes(normalized) ||
            pub.description.toLowerCase().includes(normalized) ||
            pub.tagline.toLowerCase().includes(normalized),
        )
      : PUBLICATIONS

    const topics = normalized
      ? TOPICS.filter(
          (topic) =>
            topic.name.toLowerCase().includes(normalized) ||
            topic.description.toLowerCase().includes(normalized),
        )
      : TOPICS

    return { articles, authors, publications, topics }
  }, [normalized])

  const tabs: TabItem<SearchScope>[] = [
    { value: 'articles', label: 'Articles', count: results.articles.length },
    { value: 'authors', label: 'Authors', count: results.authors.length },
    { value: 'publications', label: 'Publications', count: results.publications.length },
    { value: 'topics', label: 'Topics', count: results.topics.length },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Search"
        description="Search across placeholder articles, authors, publications, and topics."
      />

      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => handleQueryChange(event.target.value)}
          placeholder="Try searching for React, PostgreSQL, Maya, or API..."
          className="h-12 pl-11 text-base"
          aria-label="Search platform content"
        />
      </div>

      <Tabs items={tabs} value={scope} onChange={setScope} />

      {scope === 'articles' &&
        (results.articles.length > 0 ? (
          <div className="space-y-4">
            {results.articles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchIcon}
            title="No matching articles"
            description="Try a broader keyword or switch tabs to check authors, publications, or topics."
          />
        ))}

      {scope === 'authors' &&
        (results.authors.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {results.authors.map((author) => (
              <AuthorCard key={author.id} author={author} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchIcon}
            title="No matching authors"
            description="Check the spelling or search by role or topic instead."
          />
        ))}

      {scope === 'publications' &&
        (results.publications.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2">
            {results.publications.map((pub) => (
              <PublicationCard key={pub.id} publication={pub} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchIcon}
            title="No matching publications"
            description="No publications match your search query."
          />
        ))}

      {scope === 'topics' &&
        (results.topics.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {results.topics.map((topic) => (
              <Link key={topic.slug} href={topicExplorePath(topic.slug)}>
                <Card className="h-full p-5 transition-colors hover:border-primary/40 hover:bg-muted/30">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground">{topic.name}</h3>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {topic.articlesCount} articles
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-muted-foreground">{topic.description}</p>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchIcon}
            title="No matching topics"
            description="No topics match your search query."
          />
        ))}
    </div>
  )
}
