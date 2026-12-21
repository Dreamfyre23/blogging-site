'use client'

import { useEffect, useState } from 'react'
import {
  ArrowRight,
  FileEdit,
  FileText,
  Loader2,
  PenSquare,
  TrendingUp,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ViewsChart } from '@/features/analytics/components/ViewsChart'
import {
  getUserDashboardMetrics,
  type UserDashboardMetrics,
} from '@/features/analytics/services/dashboardMetricsService'
import { ArticleTable } from '@/features/articles/components/ArticleTable'
import { ROUTES } from '@/lib/routes'
import { formatCompactNumber } from '@/utils/format'
import { cn } from '@/lib/utils'

export function DashboardOverviewPage() {
  const { profile, user } = useAuth()
  const greetingName =
    profile?.display_name?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'Creator'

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
    <div className="space-y-8">
      <PageHeader
        title={`Welcome back, ${greetingName}`}
        description="Overview of your articles, drafts, followers, and reader engagement."
        action={
          <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
            <PenSquare className="h-4 w-4" aria-hidden="true" />
            Write an article
          </Link>
        }
      />

      {state.error && <AuthStatusAlert variant="error" message={state.error} />}

      {loading ? (
        <Card className="p-10">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            Loading your workspace overview...
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total articles"
              value={metrics?.totalArticles ?? 0}
              icon={FileText}
            />
            <StatCard
              label="Published"
              value={metrics?.publishedArticles ?? 0}
              icon={TrendingUp}
            />
            <StatCard
              label="Drafts"
              value={metrics?.draftArticles ?? 0}
              icon={FileEdit}
            />
            <StatCard
              label="Followers"
              value={formatCompactNumber(metrics?.followersCount ?? 0)}
              icon={Users}
            />
          </div>

          {metrics && <ViewsChart data={metrics.activitySeries} />}

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Recent articles
              </h2>
              <Link
                href={ROUTES.dashboardArticles}
                className={cn(
                  buttonVariants({ variant: 'ghost', size: 'sm' }),
                  'text-muted-foreground',
                )}
              >
                View all
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {metrics && metrics.recentArticles.length > 0 ? (
              <ArticleTable articles={metrics.recentArticles} />
            ) : (
              <EmptyState
                icon={FileText}
                title="No articles yet"
                description="Articles you write or publish under this account will appear here."
                action={
                  <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
                    <PenSquare className="h-4 w-4" aria-hidden="true" />
                    Write your first article
                  </Link>
                }
              />
            )}
          </section>
        </>
      )}

      <Card className="flex flex-col gap-3 border-dashed bg-muted/30 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Automate publishing with REST API & MCP
          </h3>
          <p className="text-xs text-muted-foreground">
            Manage scoped API tokens and connect AI agents in the Developer portal.
          </p>
        </div>
        <Link
          href={ROUTES.dashboardDeveloper}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Developer settings
        </Link>
      </Card>
    </div>
  )
}
