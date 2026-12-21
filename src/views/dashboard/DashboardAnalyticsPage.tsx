import { Bookmark, Eye, Heart, Users } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ViewsChart } from '@/features/analytics/components/ViewsChart'
import { CURRENT_USER, DASHBOARD_STATS, getArticlesByAuthor, VIEWS_SERIES } from '@/data'
import { formatCompactNumber } from '@/utils/format'

export function DashboardAnalyticsPage() {
  const articles = getArticlesByAuthor(CURRENT_USER.id).sort(
    (a, b) => b.viewsCount - a.viewsCount,
  )
  const totalLikes = articles.reduce((sum, item) => sum + item.likesCount, 0)
  const totalBookmarks = articles.reduce((sum, item) => sum + item.bookmarksCount, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Placeholder audience and engagement metrics for your published work."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total views"
          value={formatCompactNumber(DASHBOARD_STATS.totalViews)}
          icon={Eye}
          trend={`+${DASHBOARD_STATS.viewsChangePercent}% vs last month`}
        />
        <StatCard
          label="Followers"
          value={formatCompactNumber(DASHBOARD_STATS.followersCount)}
          icon={Users}
          trend={`+${DASHBOARD_STATS.followersChangePercent}% vs last month`}
        />
        <StatCard label="Total likes" value={formatCompactNumber(totalLikes)} icon={Heart} />
        <StatCard
          label="Bookmarks"
          value={formatCompactNumber(totalBookmarks)}
          icon={Bookmark}
        />
      </div>

      <ViewsChart data={VIEWS_SERIES} />

      <Card>
        <CardHeader>
          <CardTitle>Top performing articles</CardTitle>
          <CardDescription>Ranked by views using placeholder statistics.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border">
            {articles.map((article) => (
              <div
                key={article.id}
                className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{article.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {article.tags.join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-5 text-xs text-muted-foreground tabular-nums">
                  <span>
                    <strong className="text-foreground">
                      {formatCompactNumber(article.viewsCount)}
                    </strong>{' '}
                    views
                  </span>
                  <span>
                    <strong className="text-foreground">
                      {formatCompactNumber(article.likesCount)}
                    </strong>{' '}
                    likes
                  </span>
                  <span>
                    <strong className="text-foreground">
                      {formatCompactNumber(article.bookmarksCount)}
                    </strong>{' '}
                    saves
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
