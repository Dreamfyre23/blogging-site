'use client'

import { ArrowRight, Eye, FileEdit, FileText, PenSquare, TrendingUp } from 'lucide-react'
import Link from 'next/link'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { ArticleTable } from '@/features/articles/components/ArticleTable'
import { ViewsChart } from '@/features/analytics/components/ViewsChart'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ROUTES } from '@/lib/routes'
import { CURRENT_USER, DASHBOARD_STATS, getArticlesByAuthor, VIEWS_SERIES } from '@/data'
import { formatCompactNumber } from '@/utils/format'
import { cn } from '@/lib/utils'

export function DashboardOverviewPage() {
  const { profile, user } = useAuth()
  const greetingName =
    profile?.display_name?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    CURRENT_USER.name.split(' ')[0]
  const recentArticles = getArticlesByAuthor(CURRENT_USER.id, true)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5)

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome back, ${greetingName}`}
        description="Here is a quick snapshot of your articles, drafts, and readership (placeholder stats)."
        action={
          <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
            <PenSquare className="h-4 w-4" aria-hidden="true" />
            Write an article
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total articles" value={DASHBOARD_STATS.totalArticles} icon={FileText} />
        <StatCard label="Published" value={DASHBOARD_STATS.publishedArticles} icon={TrendingUp} />
        <StatCard label="Drafts" value={DASHBOARD_STATS.draftArticles} icon={FileEdit} />
        <StatCard
          label="Total views"
          value={formatCompactNumber(DASHBOARD_STATS.totalViews)}
          icon={Eye}
          trend={`+${DASHBOARD_STATS.viewsChangePercent}% vs last month`}
        />
      </div>

      <ViewsChart data={VIEWS_SERIES} />

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Recent articles</h2>
          <Link
            href={ROUTES.dashboardArticles}
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'text-muted-foreground')}
          >
            View all
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <ArticleTable articles={recentArticles} />
      </section>

      <Card className="flex flex-col gap-3 border-dashed bg-muted/30 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Automate publishing with the REST API
          </h3>
          <p className="text-xs text-muted-foreground">
            Manage scoped tokens and review upcoming endpoint placeholders in the Developer section.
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
