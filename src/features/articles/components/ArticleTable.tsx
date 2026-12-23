import { Eye, PenSquare } from 'lucide-react'
import Link from 'next/link'
import { ArticleCoverPlaceholder } from '@/components/articles/ArticleCoverPlaceholder'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { ARTICLE_STATUS_META } from '@/features/articles/services/publishingService'
import type { DashboardArticleRow } from '@/features/analytics/services/dashboardMetricsService'
import { articlePath, ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import { formatCompactNumber, formatDate } from '@/utils/format'

interface ArticleTableProps {
  articles: DashboardArticleRow[]
}

export function ArticleTable({ articles }: ArticleTableProps) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Article</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Engagement</th>
              <th className="px-3 py-3">Last modified</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {articles.map((article) => {
              const meta = ARTICLE_STATUS_META[article.status]
              const totalEngagement =
                article.likeCount +
                article.clapCount +
                article.commentCount +
                article.bookmarkCount
              const viewHref =
                article.status === 'published' && article.author_username
                  ? article.publication_slug
                    ? `/p/${article.publication_slug}/${article.slug}`
                    : articlePath(article.author_username, article.slug)
                  : null

              return (
                <tr key={article.id} className="transition-colors hover:bg-muted/30">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="hidden h-11 w-16 shrink-0 overflow-hidden rounded-md bg-muted sm:block">
                        {article.cover_image_url ? (
                          <img
                            src={article.cover_image_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ArticleCoverPlaceholder compact className="h-full w-full" />
                        )}
                      </div>
                      <div className="min-w-0 max-w-[260px] xl:max-w-[340px] space-y-0.5">
                        <p className="truncate font-semibold text-foreground">{article.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {article.publication_name ?? 'Personal blog'}
                          {article.tags.length > 0 ? ` · ${article.tags.slice(0, 2).join(', ')}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                  </td>
                  <td className="px-3 py-3.5 tabular-nums text-muted-foreground">
                    {article.status === 'published'
                      ? formatCompactNumber(totalEngagement)
                      : '—'}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                    {formatDate(article.updated_at)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      {viewHref && (
                        <Link
                          href={viewHref}
                          className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }))}
                          title="View article"
                          aria-label={`View ${article.title}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                      )}
                      <Link
                        href={`${ROUTES.dashboardArticles}/${article.id}/edit`}
                        className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }))}
                        title="Edit article"
                        aria-label={`Edit ${article.title}`}
                      >
                        <PenSquare className="h-4 w-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
