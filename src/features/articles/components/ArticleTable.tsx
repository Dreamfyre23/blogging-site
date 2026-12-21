import { Eye, MoreHorizontal, PenSquare, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { articlePath } from '@/lib/routes'
import { getAuthorById, getPublicationById } from '@/data'
import { formatCompactNumber, formatDate } from '@/utils/format'
import type { Article } from '@/types'
import { cn } from '@/lib/utils'

interface ArticleTableProps {
  articles: Article[]
  onActionClick?: (action: string, article: Article) => void
}

export function ArticleTable({ articles, onActionClick }: ArticleTableProps) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Article</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Views</th>
              <th className="px-3 py-3">Last modified</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {articles.map((article) => {
              const author = getAuthorById(article.authorId)
              const publication = getPublicationById(article.publicationId)
              const viewHref = author ? articlePath(author.username, article.slug) : '#'
              return (
                <tr key={article.id} className="transition-colors hover:bg-muted/30">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={article.coverUrl}
                        alt=""
                        className="hidden h-11 w-16 shrink-0 rounded-md object-cover bg-muted sm:block"
                      />
                      <div className="min-w-0 max-w-[260px] xl:max-w-[340px] space-y-0.5">
                        <p className="truncate font-semibold text-foreground">{article.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {publication ? publication.name : 'Personal blog'} ·{' '}
                          {article.tags.slice(0, 2).join(', ')}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <Badge variant={article.status === 'published' ? 'success' : 'warning'}>
                      {article.status === 'published' ? 'Published' : 'Draft'}
                    </Badge>
                  </td>
                  <td className="px-3 py-3.5 tabular-nums text-muted-foreground">
                    {article.status === 'published' ? formatCompactNumber(article.viewsCount) : '—'}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                    {formatDate(article.updatedAt)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-0.5">
                      {article.status === 'published' && (
                        <Link
                          href={viewHref}
                          className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }))}
                          title="View article"
                          aria-label={`View ${article.title}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Edit placeholder"
                        aria-label={`Edit ${article.title}`}
                        onClick={() => onActionClick?.('edit', article)}
                      >
                        <PenSquare className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Delete placeholder"
                        aria-label={`Delete ${article.title}`}
                        onClick={() => onActionClick?.('delete', article)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="More options placeholder"
                        aria-label={`More options for ${article.title}`}
                        onClick={() => onActionClick?.('more', article)}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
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
