import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight, FileText, Globe, Rss, Tag, Users } from 'lucide-react'
import { ArticleCoverPlaceholder } from '@/components/articles/ArticleCoverPlaceholder'
import { EmptyState } from '@/components/common/EmptyState'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { FollowPublicationButton } from '@/features/engagement/components/FollowPublicationButton'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { absoluteUrl } from '@/lib/site'
import { authorPath } from '@/lib/routes'
import { formatDate } from '@/utils/format'

export const revalidate = 60

interface PublicationPageProps {
  params: Promise<{ publicationSlug: string }>
  searchParams: Promise<{ page?: string }>
}

export async function generateMetadata({ params }: PublicationPageProps): Promise<Metadata> {
  const { publicationSlug } = await params
  const supabase = await createServerSupabaseClient()
  if (!supabase) return { title: publicationSlug }

  const { data: pub } = await supabase
    .from('publications')
    .select('name, slug, description, cover_image_url')
    .eq('slug', publicationSlug.toLowerCase())
    .maybeSingle()

  if (!pub) return { title: 'Publication not found' }

  const canonical = absoluteUrl(`/p/${pub.slug}`)
  return {
    title: pub.name,
    description: pub.description ?? `Articles published in ${pub.name}.`,
    alternates: {
      canonical,
      types: { 'application/rss+xml': `/p/${pub.slug}/feed.xml` },
    },
    openGraph: {
      type: 'website',
      title: pub.name,
      description: pub.description ?? `Articles published in ${pub.name}.`,
      url: canonical,
      images: pub.cover_image_url ? [{ url: pub.cover_image_url }] : undefined,
    },
  }
}

export default async function Page({ params, searchParams }: PublicationPageProps) {
  const { publicationSlug } = await params
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page ?? 1) || 1)
  const pageSize = 10
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const supabase = await createServerSupabaseClient()
  if (!supabase) notFound()

  const { data: publication } = await supabase
    .from('publications')
    .select('id, name, slug, description, website_url, logo_url, cover_image_url, created_at')
    .eq('slug', publicationSlug.toLowerCase())
    .maybeSingle()

  if (!publication) notFound()

  const [categoriesRes, articlesRes, followersRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name, slug')
      .eq('publication_id', publication.id)
      .order('name', { ascending: true }),
    supabase
      .from('articles')
      .select(
        'id, slug, title, excerpt, cover_image_url, published_at, author:profiles!articles_author_id_fkey(id, username, display_name, avatar_url)',
        { count: 'exact' },
      )
      .eq('publication_id', publication.id)
      .eq('status', 'published')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false })
      .range(from, to),
    supabase
      .from('publication_follows')
      .select('id', { count: 'exact', head: true })
      .eq('publication_id', publication.id),
  ])

  const followerCount = followersRes.count ?? 0

  const categories = categoriesRes.data ?? []
  const articles = (articlesRes.data ?? [])
    .map((row) => ({
      ...row,
      author: Array.isArray(row.author) ? row.author[0] : row.author,
    }))
    .filter((row): row is typeof row & { author: NonNullable<typeof row.author> } => Boolean(row.author))

  const authorMap = new Map<string, (typeof articles)[number]['author']>()
  for (const a of articles) {
    if (!authorMap.has(a.author.id)) authorMap.set(a.author.id, a.author)
  }
  const authors = Array.from(authorMap.values())
  const totalCount = articlesRes.count ?? articles.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="relative h-40 overflow-hidden bg-gradient-to-br from-primary/20 via-accent to-secondary sm:h-52">
          {publication.cover_image_url && (
            <img src={publication.cover_image_url} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="px-6 pb-6">
          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
              {publication.logo_url ? (
                <img
                  src={publication.logo_url}
                  alt={publication.name}
                  className="-mt-10 h-20 w-20 shrink-0 rounded-2xl border-4 border-card bg-muted object-cover shadow-sm"
                />
              ) : (
                <span className="-mt-10 flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-card bg-primary text-2xl font-bold text-primary-foreground shadow-sm">
                  {publication.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="pt-1 sm:pt-3 sm:pb-0.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {publication.name}
                </h1>
                <p className="text-xs text-muted-foreground">/p/{publication.slug}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <FollowPublicationButton
                publicationId={publication.id}
                publicationName={publication.name}
                initialFollowerCount={followerCount}
              />
              <a
                href={`/p/${publication.slug}/feed.xml`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <Rss className="h-3.5 w-3.5" aria-hidden="true" />
                RSS Feed
              </a>
            </div>
          </div>

          {publication.description && (
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {publication.description}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-4 w-4" aria-hidden="true" />
              <strong className="font-semibold text-foreground tabular-nums">{totalCount}</strong>{' '}
              published {totalCount === 1 ? 'article' : 'articles'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4" aria-hidden="true" />
              <strong className="font-semibold text-foreground tabular-nums">{authors.length}</strong>{' '}
              {authors.length === 1 ? 'author' : 'authors'}
            </span>
            {publication.website_url && (
              <a
                href={publication.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                {publication.website_url.replace(/^https?:\/\//, '')}
              </a>
            )}
          </div>
        </div>
      </div>

      {categories.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            Categories
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/search?publication=${encodeURIComponent(publication.slug)}&category=${encodeURIComponent(cat.slug)}`}
              >
                <Badge variant="outline" className="px-3 py-1 text-xs">
                  {cat.name}
                </Badge>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-12">
        <section className="space-y-5 lg:col-span-8">
          <h2 className="text-xl font-bold tracking-tight">Published articles</h2>
          {articles.length > 0 ? (
            <div className="space-y-4">
              {articles.map((article) => (
                <Card
                  key={article.id}
                  className="p-5 hover:border-primary/30 hover:shadow-xs transition-all"
                >
                  <div className="flex flex-col-reverse gap-5 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Link
                          href={authorPath(article.author.username)}
                          className="inline-flex items-center gap-2 font-medium text-foreground hover:text-primary"
                        >
                          <Avatar
                            name={article.author.display_name}
                            src={article.author.avatar_url ?? undefined}
                            size="xs"
                          />
                          {article.author.display_name}
                        </Link>
                        {article.published_at && (
                          <>
                            <span aria-hidden="true">·</span>
                            <time dateTime={article.published_at}>
                              {formatDate(article.published_at)}
                            </time>
                          </>
                        )}
                      </div>
                      <Link href={`/p/${publication.slug}/${article.slug}`}>
                        <h3 className="text-lg font-bold leading-snug text-foreground hover:text-primary">
                          {article.title}
                        </h3>
                      </Link>
                      {article.excerpt && (
                        <p className="line-clamp-2 text-sm text-muted-foreground">
                          {article.excerpt}
                        </p>
                      )}
                    </div>
                    <Link
                      href={`/p/${publication.slug}/${article.slug}`}
                      className="block aspect-[16/10] w-full shrink-0 overflow-hidden rounded-lg bg-muted sm:w-44"
                    >
                      {article.cover_image_url ? (
                        <img
                          src={article.cover_image_url}
                          alt={article.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ArticleCoverPlaceholder className="h-full w-full" />
                      )}
                    </Link>
                  </div>
                </Card>
              ))}

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border pt-5 text-xs text-muted-foreground">
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex gap-2">
                    {page > 1 && (
                      <Link
                        href={`/p/${publication.slug}?page=${page - 1}`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </Link>
                    )}
                    {page < totalPages && (
                      <Link
                        href={`/p/${publication.slug}?page=${page + 1}`}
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
          ) : (
            <EmptyState
              icon={FileText}
              title="No published articles yet"
              description="Articles published in this publication will appear here."
            />
          )}
        </section>

        <aside className="space-y-4 lg:col-span-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Authors &amp; contributors
          </h2>
          {authors.length > 0 ? (
            <div className="space-y-3">
              {authors.map((author) => (
                <Card key={author.id} className="p-4">
                  <Link href={authorPath(author.username)} className="flex items-center gap-3 group">
                    <Avatar
                      name={author.display_name}
                      src={author.avatar_url ?? undefined}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                        {author.display_name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">@{author.username}</p>
                    </div>
                  </Link>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-5 text-sm text-muted-foreground border-dashed bg-muted/25">
              Public author attribution appears once articles are published.
            </Card>
          )}
        </aside>
      </div>
    </div>
  )
}
