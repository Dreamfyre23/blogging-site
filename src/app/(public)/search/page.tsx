import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Search as SearchIcon } from 'lucide-react'
import { PublicArticleCard } from '@/components/articles/PublicArticleCard'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { searchPublicArticles } from '@/lib/publicQueries'
import { absoluteUrl } from '@/lib/site'

export const revalidate = 60

export const metadata: Metadata = {
  title: 'Search articles',
  description: 'Search publicly published articles by title, excerpt, content, author, publication, category, or tag.',
  alternates: { canonical: absoluteUrl('/search') },
}

interface SearchPageProps {
  searchParams: Promise<{
    q?: string
    author?: string
    publication?: string
    category?: string
    tag?: string
    page?: string
  }>
}

function buildSearchUrl(params: Record<string, string | undefined>, page: number): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v?.trim()) sp.set(k, v.trim())
  }
  if (page > 1) sp.set('page', String(page))
  const qs = sp.toString()
  return qs ? `/search?${qs}` : '/search'
}

export default async function Page({ searchParams }: SearchPageProps) {
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page ?? 1) || 1)
  const pageSize = 10

  const { items, totalCount, facets } = await searchPublicArticles({
    q: sp.q,
    author: sp.author,
    publication: sp.publication,
    category: sp.category,
    tag: sp.tag,
    page,
    pageSize,
  })

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const hasActiveFilters = Boolean(sp.q || sp.author || sp.publication || sp.category || sp.tag)

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Search"
        description="Powered by PostgreSQL full-text search across public article titles, excerpts, and content."
      />

      {/* Server-rendered GET search form (works without JS!) */}
      <form
        method="GET"
        action="/search"
        className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="relative sm:col-span-2 lg:col-span-4">
          <SearchIcon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ''}
            placeholder="Search articles..."
            aria-label="Search query"
            className="flex h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
          />
        </div>

        <select
          name="author"
          defaultValue={sp.author ?? ''}
          aria-label="Filter by author"
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground lg:col-span-2"
        >
          <option value="">All authors</option>
          {facets.authors.map((a) => (
            <option key={a.username} value={a.username}>
              {a.display_name} (@{a.username})
            </option>
          ))}
        </select>

        <select
          name="publication"
          defaultValue={sp.publication ?? ''}
          aria-label="Filter by publication"
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground lg:col-span-2"
        >
          <option value="">All publications</option>
          {facets.publications.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          name="tag"
          defaultValue={sp.tag ?? ''}
          aria-label="Filter by tag"
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground lg:col-span-2"
        >
          <option value="">All tags</option>
          {facets.tags.map((t) => (
            <option key={t.slug} value={t.slug}>
              #{t.name}
            </option>
          ))}
        </select>

        <div className="flex gap-2 lg:col-span-2">
          <button type="submit" className={buttonVariants({ className: 'flex-1' })}>
            Search
          </button>
          {hasActiveFilters && (
            <Link href="/search" className={buttonVariants({ variant: 'outline' })}>
              Clear
            </Link>
          )}
        </div>
      </form>

      {/* Active category filter pill */}
      {sp.category && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Category:</span>
          <Badge variant="secondary">{sp.category}</Badge>
          <Link
            href={buildSearchUrl({ ...sp, category: undefined }, 1)}
            className="text-primary hover:underline"
          >
            Remove
          </Link>
        </div>
      )}

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {totalCount} {totalCount === 1 ? 'article' : 'articles'} found
        </span>
      </div>

      {items.length > 0 ? (
        <div className="space-y-4">
          {items.map((article) => (
            <PublicArticleCard key={article.id} article={article} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={SearchIcon}
          title="No matching articles"
          description={
            hasActiveFilters
              ? 'Try broadening your keywords or clearing one of the active filters.'
              : 'No publicly published articles are available yet.'
          }
          action={
            hasActiveFilters ? (
              <Link href="/search" className={buttonVariants({ variant: 'outline' })}>
                Reset filters
              </Link>
            ) : undefined
          }
        />
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-6 text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={buildSearchUrl(sp, page - 1)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildSearchUrl(sp, page + 1)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
