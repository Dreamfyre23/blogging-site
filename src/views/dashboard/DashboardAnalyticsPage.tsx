'use client'

import { useEffect, useState } from 'react'
import { Bookmark, FileText, Heart, Loader2, MessageCircle, PenSquare, Users } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ViewsChart } from '@/features/analytics/components/ViewsChart'
import {
  getUserDashboardMetrics,
  type UserDashboardMetrics,
} from '@/features/analytics/services/dashboardMetricsService'
import { ROUTES } from '@/lib/routes'
import { formatCompactNumber } from '@/utils/format'

export function DashboardAnalyticsPage() {
  const { user } = useAuth()
  const [state, setState] = useState<{
    userId: string | null
    metrics: UserDashboardMetrics | null
    error: string | null
  }>({ userId: null, metrics: null, error: null })

  useEffect(() => {
    if (!user) return
    let active = true

    getUserDashboardMetrics(user.id).then((res) => {
      if (!active) return
      setState({
        userId: user.id,
        metrics: res.metrics,
        error: res.error ?? null,
      })
    })

    return () => {
      active = false
    }
  }, [user])

  const loading = Boolean(user && state.userId !== user.id)
  const metrics = state.metrics

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Followers and reader engagement across articles published by your account."
      />

      {state.error && <AuthStatusAlert variant="error" message={state.error} />}

      {loading ? (
        <Card className="p-10">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            Loading your analytics...
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Followers"
              value={formatCompactNumber(metrics?.followersCount ?? 0)}
              icon={Users}
            />
            <StatCard
              label="Reactions"
              value={formatCompactNumber(metrics?.totalReactions ?? 0)}
              icon={Heart}
            />
            <StatCard
              label="Comments"
              value={formatCompactNumber(metrics?.totalComments ?? 0)}
              icon={MessageCircle}
            />
            <StatCard
              label="Bookmarks"
              value={formatCompactNumber(metrics?.totalBookmarks ?? 0)}
              icon={Bookmark}
            />
          </div>

          {metrics && <ViewsChart data={metrics.activitySeries} />}

          <Card>
            <CardHeader>
              <CardTitle>Published article performance</CardTitle>
              <CardDescription>
                Ranked by total reactions, comments, and bookmarks on your published articles.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {metrics && metrics.topArticles.length > 0 ? (
                <div className="divide-y divide-border">
                  {metrics.topArticles.map((article) => (
                    <div
                      key={article.id}
                      className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`${ROUTES.dashboardArticles}/${article.id}/edit`}
                          className="truncate text-sm font-medium text-foreground hover:text-primary"
                        >
                          {article.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {article.publication_name ?? 'Personal blog'}
                          {article.tags.length > 0 ? ` · ${article.tags.join(' · ')}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-5 text-xs text-muted-foreground tabular-nums">
                        <span>
                          <strong className="text-foreground">
                            {formatCompactNumber(article.likeCount + article.clapCount)}
                          </strong>{' '}
                          reactions
                        </span>
                        <span>
                          <strong className="text-foreground">
                            {formatCompactNumber(article.commentCount)}
                          </strong>{' '}
                          comments
                        </span>
                        <span>
                          <strong className="text-foreground">
                            {formatCompactNumber(article.bookmarkCount)}
                          </strong>{' '}
                          saves
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={FileText}
                  title="No published articles yet"
                  description="Publish an article from your account to see engagement metrics here."
                  action={
                    <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
                      <PenSquare className="h-4 w-4" aria-hidden="true" />
                      Write an article
                    </Link>
                  }
                />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
