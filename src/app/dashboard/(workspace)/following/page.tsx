'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BookOpen, Compass, Loader2, UserMinus, Users } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useToast } from '@/components/feedback/useToast'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  listViewerFollowing,
  toggleAuthorFollow,
  togglePublicationFollow,
} from '@/features/engagement/services/engagementService'
import type { FollowedPublicationItem, FollowProfileItem } from '@/features/engagement/types'
import { authorPath, publicationPath, ROUTES } from '@/lib/routes'

export default function FollowingDashboardPage() {
  const { notify } = useToast()
  const [authors, setAuthors] = useState<FollowProfileItem[]>([])
  const [publications, setPublications] = useState<FollowedPublicationItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    listViewerFollowing()
      .then((res) => {
        if (cancelled) return
        setAuthors(res.authors)
        setPublications(res.publications)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleUnfollowAuthor(userId: string, name: string) {
    try {
      await toggleAuthorFollow(userId, false)
      setAuthors((prev) => prev.filter((a) => a.id !== userId))
      notify({ title: `Unfollowed ${name}`, variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not unfollow author',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  async function handleUnfollowPublication(pubId: string, name: string) {
    try {
      await togglePublicationFollow(pubId, false)
      setPublications((prev) => prev.filter((p) => p.id !== pubId))
      notify({ title: `Unfollowed ${name}`, variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not unfollow publication',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Following"
        description="Authors and publications powering your personalized reader feed."
        action={
          <div className="flex items-center gap-2">
            <Link href={ROUTES.feed} className={buttonVariants({ size: 'sm' })}>
              View feed
            </Link>
            <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <Compass className="h-4 w-4" aria-hidden="true" />
              Discover
            </Link>
          </div>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-14 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading your subscriptions…
        </div>
      ) : authors.length === 0 && publications.length === 0 ? (
        <EmptyState
          icon={Users}
          title="You are not following anyone yet"
          description="Follow authors and publications to receive updates in your reading feed and notifications."
          action={
            <Link href={ROUTES.explore} className={buttonVariants({ size: 'sm' })}>
              Browse authors & publications
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                Followed Authors ({authors.length})
              </CardTitle>
              <CardDescription>Writers whose new public articles appear in your feed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {authors.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">No followed authors yet.</p>
              ) : (
                authors.map((author) => (
                  <div
                    key={author.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                  >
                    <Link
                      href={authorPath(author.username)}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <Avatar
                        name={author.display_name}
                        src={author.avatar_url ?? undefined}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {author.display_name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">@{author.username}</p>
                      </div>
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnfollowAuthor(author.id, author.display_name)}
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      Unfollow
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                Followed Publications ({publications.length})
              </CardTitle>
              <CardDescription>Publications you track across the community.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {publications.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">No followed publications yet.</p>
              ) : (
                publications.map((pub) => (
                  <div
                    key={pub.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                  >
                    <Link
                      href={publicationPath(pub.slug)}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      {pub.logo_url ? (
                        <img
                          src={pub.logo_url}
                          alt={pub.name}
                          className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-border"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                          {pub.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{pub.name}</p>
                        <p className="truncate text-xs text-muted-foreground">/p/{pub.slug}</p>
                      </div>
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnfollowPublication(pub.id, pub.name)}
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      Unfollow
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
