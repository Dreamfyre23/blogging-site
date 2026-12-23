'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  PenSquare,
  RotateCcw,
  Search,
  Send,
  Trash2,
} from 'lucide-react'
import Link from 'next/link'
import { ArticleCoverPlaceholder } from '@/components/articles/ArticleCoverPlaceholder'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useToast } from '@/components/feedback/useToast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, type TabItem } from '@/components/ui/tabs'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  PublishConfirmDialog,
  type PublishDialogMode,
} from '@/features/articles/components/PublishConfirmDialog'
import {
  archiveArticle,
  ARTICLE_STATUS_META,
  canPublishDirectly,
  canReviewSubmissions,
  getScheduledPublishFailures,
  listManageableArticles,
  publishArticleNow,
  requestArticleChanges,
  scheduleArticle,
  submitArticleForReview,
  unpublishArticle,
  type ManagedArticleItem,
  type ScheduledFailureRecord,
} from '@/features/articles/services/publishingService'
import { deleteArticleDraft } from '@/features/editor/services/articleEditorService'
import { getMyPublications } from '@/features/publications/services/publicationService'
import { articlePath, ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'
import type { ArticleStatus, ArticleVisibility, PublicationRole } from '@/types/database.types'
import { cn } from '@/lib/utils'

type StatusFilter = 'all' | ArticleStatus
type SortOption = 'updated_desc' | 'updated_asc' | 'published_desc'

const PAGE_SIZE = 10

const statusTabs: TabItem<StatusFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'pending_review', label: 'Pending review' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'archived', label: 'Archived' },
]

export function DashboardArticlesPage() {
  const { user } = useAuth()
  const { notify } = useToast()
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortOption>('updated_desc')
  const [page, setPage] = useState(1)
  const [refreshTick, setRefreshTick] = useState(0)
  const [roleByPub, setRoleByPub] = useState<Map<string, PublicationRole>>(new Map())
  const [failures, setFailures] = useState<ScheduledFailureRecord[]>([])

  const [state, setState] = useState<{
    key: string | null
    items: ManagedArticleItem[]
    totalCount: number
    error: string | null
  }>({ key: null, items: [], totalCount: 0, error: null })

  const [deleteTarget, setDeleteTarget] = useState<ManagedArticleItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [workflowTarget, setWorkflowTarget] = useState<{
    article: ManagedArticleItem
    mode: PublishDialogMode
    submitting: boolean
    error: string | null
  } | null>(null)

  const queryKey = user ? `${user.id}:${filter}:${search}:${sort}:${page}:${refreshTick}` : null

  useEffect(() => {
    if (!user) return
    let active = true

    async function loadMeta() {
      const [pubsRes, failList] = await Promise.all([
        getMyPublications(user!.id),
        getScheduledPublishFailures(),
      ])
      if (!active) return
      const map = new Map<string, PublicationRole>()
      for (const item of pubsRes.items) {
        map.set(item.publication.id, item.role)
      }
      setRoleByPub(map)
      setFailures(failList)
    }

    void loadMeta()
    return () => {
      active = false
    }
  }, [refreshTick, user])

  useEffect(() => {
    if (!user || !queryKey) return
    let active = true

    async function load() {
      const res = await listManageableArticles({
        authorId: user!.id,
        status: filter,
        search,
        sort,
        page,
        pageSize: PAGE_SIZE,
      })
      if (!active) return
      setState({
        key: queryKey,
        items: res.items,
        totalCount: res.totalCount,
        error: res.error ?? null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [filter, page, queryKey, search, sort, user])

  const reload = useCallback(() => setRefreshTick((n) => n + 1), [])

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    const res = await deleteArticleDraft(deleteTarget.id)
    setDeleting(false)
    setDeleteTarget(null)

    if (res.error) {
      notify({ title: 'Delete failed', description: res.error, variant: 'error' })
      return
    }
    notify({ title: 'Article deleted', variant: 'success' })
    reload()
  }

  async function handleQuickStatus(
    article: ManagedArticleItem,
    action: 'unpublish' | 'archive' | 'submit_review',
  ) {
    const res =
      action === 'unpublish'
        ? await unpublishArticle(article.id)
        : action === 'archive'
          ? await archiveArticle(article.id)
          : await submitArticleForReview(article.id)

    if (res.error) {
      notify({ title: 'Action failed', description: res.error, variant: 'error' })
      return
    }

    notify({
      title:
        action === 'unpublish'
          ? 'Returned to draft'
          : action === 'archive'
            ? 'Article archived'
            : 'Submitted for review',
      variant: 'success',
    })
    reload()
  }

  async function handleWorkflowConfirm(options: {
    mode: PublishDialogMode
    visibility: ArticleVisibility
    scheduledAt?: string
    reviewNote?: string
  }) {
    if (!workflowTarget) return
    setWorkflowTarget((prev) => (prev ? { ...prev, submitting: true, error: null } : null))

    const { article } = workflowTarget
    let err: string | undefined

    if (options.mode === 'publish' || options.mode === 'approve') {
      err = (await publishArticleNow(article.id, options.visibility)).error
    } else if (options.mode === 'schedule' && options.scheduledAt) {
      err = (await scheduleArticle(article.id, options.scheduledAt, options.visibility)).error
    } else if (options.mode === 'submit_review') {
      err = (await submitArticleForReview(article.id)).error
    } else if (options.mode === 'request_changes') {
      err = (await requestArticleChanges(article.id, options.reviewNote ?? '')).error
    }

    if (err) {
      setWorkflowTarget((prev) => (prev ? { ...prev, submitting: false, error: err ?? null } : null))
      notify({ title: 'Action failed', description: err, variant: 'error' })
      return
    }

    setWorkflowTarget(null)
    notify({
      title:
        options.mode === 'approve'
          ? 'Article approved & published'
          : options.mode === 'publish'
            ? 'Article published'
            : options.mode === 'schedule'
              ? 'Article scheduled'
              : options.mode === 'submit_review'
                ? 'Submitted for review'
                : 'Changes requested',
      variant: options.mode === 'request_changes' ? 'info' : 'success',
    })
    reload()
  }

  const loading = Boolean(queryKey && state.key !== queryKey)
  const totalPages = Math.max(1, Math.ceil(state.totalCount / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Articles"
        description="Write, review, schedule, publish, and manage articles across your personal blog and publications."
        action={
          <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
            <PenSquare className="h-4 w-4" aria-hidden="true" />
            New article
          </Link>
        }
      />

      {failures.length > 0 && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive space-y-1.5">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Recent scheduled publishing failures
          </div>
          {failures.slice(0, 3).map((failure) => (
            <p key={failure.id}>
              <strong>{failure.article_title ?? 'Article'}:</strong>{' '}
              {failure.error_message ?? 'Unknown error'} ({formatDate(failure.attempted_at)})
            </p>
          ))}
        </div>
      )}

      {state.error && <AuthStatusAlert variant="error" message={state.error} />}

      <Tabs
        items={statusTabs}
        value={filter}
        onChange={(next) => {
          setFilter(next)
          setPage(1)
        }}
      />

      {/* Search & sort */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search articles by title..."
            className="pl-9"
          />
        </div>

        <select
          aria-label="Sort articles"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortOption)}
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
        >
          <option value="updated_desc">Recently updated</option>
          <option value="updated_asc">Oldest updated</option>
          <option value="published_desc">Recently published</option>
        </select>
      </div>

      {loading ? (
        <Card className="p-10">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            Loading articles...
          </div>
        </Card>
      ) : state.items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No articles found"
          description={
            search.trim()
              ? 'Try clearing your search term or switching status filters.'
              : 'Create a new article in the editor to get started.'
          }
          action={
            <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
              <PenSquare className="h-4 w-4" aria-hidden="true" />
              Write an article
            </Link>
          }
        />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {state.items.map((article) => {
            const meta = ARTICLE_STATUS_META[article.status]
            const pubRole = article.publication_id
              ? roleByPub.get(article.publication_id) ?? null
              : null
            const canPublish = canPublishDirectly(article.publication_id, pubRole)
            const canReview = canReviewSubmissions(pubRole)
            const isOwn = article.author_id === user?.id
            const canDelete = canReview || !article.publication_id || pubRole === 'author' || (isOwn && article.status === 'draft')
            const publicHref =
              article.status === 'published' && article.visibility === 'public' && article.author_username
                ? articlePath(article.author_username, article.slug)
                : null

            return (
              <div
                key={article.id}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/25 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="hidden h-12 w-20 shrink-0 overflow-hidden rounded-md bg-muted sm:block">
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
                  <div className="min-w-0 space-y-1">
                    <Link
                      href={`${ROUTES.dashboardArticles}/${article.id}/edit`}
                      className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                    >
                      {article.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                      {article.visibility === 'unlisted' && (
                        <Badge variant="outline">Unlisted</Badge>
                      )}
                      <span>{article.publication_name ?? 'Personal blog'}</span>
                      {!isOwn && article.author_name && (
                        <span>by {article.author_name}</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        {article.status === 'scheduled' && article.scheduled_at
                          ? `Scheduled ${formatDate(article.scheduled_at)}`
                          : article.status === 'published' && article.published_at
                            ? `Published ${formatDate(article.published_at)}`
                            : `Updated ${formatDate(article.updated_at)}`}
                      </span>
                    </div>
                    {article.review_note && article.status === 'draft' && (
                      <p className="text-xs text-warning">Feedback: {article.review_note}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                  {publicHref && (
                    <Link
                      href={publicHref}
                      className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }))}
                      title="View published article"
                      aria-label={`View ${article.title}`}
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Link>
                  )}

                  <Link
                    href={`${ROUTES.dashboardArticles}/${article.id}/edit`}
                    className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                  >
                    <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Link>

                  {article.status === 'pending_review' && canReview && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          setWorkflowTarget({ article, mode: 'approve', submitting: false, error: null })
                        }
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setWorkflowTarget({
                            article,
                            mode: 'request_changes',
                            submitting: false,
                            error: null,
                          })
                        }
                      >
                        Changes
                      </Button>
                    </>
                  )}

                  {article.status === 'draft' && canPublish && (
                    <Button
                      size="sm"
                      onClick={() =>
                        setWorkflowTarget({ article, mode: 'publish', submitting: false, error: null })
                      }
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Publish
                    </Button>
                  )}

                  {article.status === 'draft' && !canPublish && isOwn && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleQuickStatus(article, 'submit_review')}
                    >
                      Submit
                    </Button>
                  )}

                  {(article.status === 'published' || article.status === 'scheduled') && canPublish && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleQuickStatus(article, 'unpublish')}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Unpublish
                    </Button>
                  )}

                  {article.status !== 'archived' && canPublish && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Archive"
                      aria-label={`Archive ${article.title}`}
                      onClick={() => void handleQuickStatus(article, 'archive')}
                    >
                      <Archive className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  )}

                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Delete"
                      aria-label={`Delete ${article.title}`}
                      onClick={() => setDeleteTarget(article)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </Card>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({state.totalCount} total)
          </span>
          <div className="flex gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? 'article'}"?`}
        description="This permanently removes the article and its revision history."
        confirmLabel="Delete article"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      {workflowTarget && (
        <PublishConfirmDialog
          key={`${workflowTarget.article.id}:${workflowTarget.mode}`}
          open
          mode={workflowTarget.mode}
          title={workflowTarget.article.title}
          slug={workflowTarget.article.slug}
          visibility={workflowTarget.article.visibility}
          publicationName={workflowTarget.article.publication_name}
          initialScheduledAt={workflowTarget.article.scheduled_at}
          loading={workflowTarget.submitting}
          error={workflowTarget.error}
          onConfirm={(opts) => void handleWorkflowConfirm(opts)}
          onCancel={() => setWorkflowTarget(null)}
        />
      )}
    </div>
  )
}
