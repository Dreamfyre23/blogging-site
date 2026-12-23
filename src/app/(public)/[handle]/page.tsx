import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BookOpen, Calendar, ChevronLeft, ChevronRight, Globe, Rss } from 'lucide-react'
import { ArticleCoverPlaceholder } from '@/components/articles/ArticleCoverPlaceholder'
import { EmptyState } from '@/components/common/EmptyState'
import { Avatar } from '@/components/ui/avatar'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { AuthorFollowControls } from '@/features/engagement/components/FollowAuthorButton'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { articleCanonicalPath } from '@/lib/publicQueries'
import { absoluteUrl } from '@/lib/site'
import { publicationPath } from '@/lib/routes'
import { formatDate } from '@/utils/format'

export const revalidate = 60

interface AuthorPageProps {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ page?: string }>
}

function parseHandle(raw: string): string | null {
  const decoded = decodeURIComponent(raw)
  if (!decoded.startsWith('@') || decoded.length <= 1) return null
  return decoded.slice(1).toLowerCase()
}

export async function generateMetadata({ params }: AuthorPageProps): Promise<Metadata> {
  const { handle } = await params
  const username = parseHandle(handle)
  if (!username) return {}

  const supabase = await createServerSupabaseClient()
  if (!supabase) return { title: `@${username}` }

  const { data: profile } = await supabase
    .from('profiles')
    .select('username, display_name, bio, avatar_url')
    .eq('username', username)
    .maybeSingle()

  if (!profile) return { title: 'Author not found' }

  const canonical = absoluteUrl(`/@${profile.username}`)
  return {
    title: `${profile.display_name} (@${profile.username})`,
    description: profile.bio ?? `Articles written by ${profile.display_name}.`,
    alternates: {
      canonical,
      types: { 'application/rss+xml': `/@${profile.username}/feed.xml` },
    },
    openGraph: {
      type: 'profile',
      title: `${profile.display_name} (@${profile.username})`,
      description: profile.bio ?? `Articles written by ${profile.display_name}.`,
      url: canonical,
      images: profile.avatar_url ? [{ url: profile.avatar_url }] : undefined,
    },
    twitter: {
      card: 'summary',
      title: `${profile.display_name} (@${profile.username})`,
      description: profile.bio ?? `Articles written by ${profile.display_name}.`,
    },
  }
}

export default async function Page({ params, searchParams }: AuthorPageProps) {
  const { handle } = await params
  const sp = await searchParams
  const username = parseHandle(handle)
  if (!username) notFound()

  const supabase = await createServerSupabaseClient()
  if (!supabase) notFound()

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, display_name, bio, avatar_url, website_url, created_at')
    .eq('username', username)
    .maybeSingle()

  if (!profile) notFound()

  const page = Math.max(1, Number(sp.page ?? 1) || 1)
  const pageSize = 10
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const [articlesRes, followersRes, followingRes] = await Promise.all([
    supabase
      .from('articles')
      .select(
        'id, slug, title, excerpt, cover_image_url, published_at, publication:publications(id, name, slug)',
        { count: 'exact' },
      )
      .eq('author_id', profile.id)
      .eq('status', 'published')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false })
      .range(from, to),
    supabase
      .from('user_follows')
      .select('id', { count: 'exact', head: true })
      .eq('following_id', profile.id),
    supabase
      .from('user_follows')
      .select('id', { count: 'exact', head: true })
      .eq('follower_id', profile.id),
  ])

  const articles = articlesRes.data
  const count = articlesRes.count
  const followerCount = followersRes.count ?? 0
  const followingCount = followingRes.count ?? 0

  const publishedArticles = (articles ?? []).map((row) => ({
    ...row,
    publication: Array.isArray(row.publication) ? row.publication[0] : row.publication,
  }))

  // Publicly attributed publications derived from published articles (never exposes private membership)
  const pubMap = new Map<string, { id: string; name: string; slug: string }>()
  for (const a of publishedArticles) {
    if (a.publication && !pubMap.has(a.publication.id)) {
      pubMap.set(a.publication.id, a.publication)
    }
  }
  const authorPublications = Array.from(pubMap.values())
  const totalCount = count ?? publishedArticles.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Card className="overflow-hidden">
        <div className="h-28 w-full bg-gradient-to-br from-primary/15 via-accent to-secondary sm:h-36" />
        <div className="px-6 pb-6">
          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
              <Avatar
                name={profile.display_name}
                src={profile.avatar_url ?? undefined}
                size="xl"
                className="-mt-12 border-4 border-card shadow-sm"
              />
              <div className="pt-1 sm:pt-3 sm:pb-0.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {profile.display_name}
                </h1>
                <p className="text-sm text-muted-foreground">@{profile.username}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <AuthorFollowControls
                authorId={profile.id}
                authorName={profile.display_name}
                initialFollowerCount={followerCount}
                initialFollowingCount={followingCount}
              />
              <a
                href={`/@${profile.username}/feed.xml`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <Rss className="h-3.5 w-3.5" aria-hidden="true" />
                RSS Feed
              </a>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-foreground/90 sm:text-[15px]">
              {profile.bio}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              Joined {formatDate(profile.created_at)}
            </span>
            {profile.website_url && (
              <a
                href={profile.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                {profile.website_url.replace(/^https?:\/\//, '')}
              </a>
            )}
          </div>
        </div>
      </Card>

      {authorPublications.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Publications
          </h2>
          <div className="flex flex-wrap gap-2">
            {authorPublications.map((pub) => (
              <Link
                key={pub.id}
                href={publicationPath(pub.slug)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-accent"
              >
                <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {pub.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Published articles</h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {totalCount} {totalCount === 1 ? 'article' : 'articles'}
          </span>
        </div>

        {publishedArticles.length > 0 ? (
          <div className="space-y-4">
            {publishedArticles.map((article) => {
              const href = articleCanonicalPath({
                slug: article.slug,
                author: { username: profile.username },
                publication: article.publication ?? null,
              })
              return (
                <Card
                  key={article.id}
                  className="p-5 transition-all hover:border-primary/30 hover:shadow-xs"
                >
                  <div className="flex flex-col-reverse gap-5 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Link href={href}>
                        <h3 className="text-lg font-bold leading-snug tracking-tight text-foreground hover:text-primary">
                          {article.title}
                        </h3>
                      </Link>
                      {article.excerpt && (
                        <p className="line-clamp-2 text-sm text-muted-foreground">
                          {article.excerpt}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {article.published_at ? formatDate(article.published_at) : ''}
                        {article.publication ? ` · in ${article.publication.name}` : ''}
                      </p>
                    </div>
                    <Link
                      href={href}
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
              )
            })}
          </div>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No published articles yet"
            description={`${profile.display_name} has not published any articles yet.`}
          />
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-5 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={`/@${profile.username}?page=${page - 1}`}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={`/@${profile.username}?page=${page + 1}`}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
