'use client'

import { useEffect, useState } from 'react'
import { FileEdit, Loader2, PenSquare, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  deleteArticleDraft,
  listMyArticles,
  type MyArticleSummary,
} from '@/features/editor/services/articleEditorService'
import { ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'
import { cn } from '@/lib/utils'

export function DashboardDraftsPage() {
  const { user } = useAuth()
  const [state, setState] = useState<{
    userId: string | null
    drafts: MyArticleSummary[]
    error: string | null
  }>({ userId: null, drafts: [], error: null })
  const [deleteTarget, setDeleteTarget] = useState<MyArticleSummary | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!user) return
    let active = true

    async function load() {
      const result = await listMyArticles(user!.id)
      if (!active) return
      setState({
        userId: user!.id,
        drafts: result.articles.filter((a) => a.status === 'draft'),
        error: result.error ?? null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [user])

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    const result = await deleteArticleDraft(deleteTarget.id)
    setDeleting(false)

    if (result.error) {
      setState((prev) => ({ ...prev, error: result.error ?? null }))
      setDeleteTarget(null)
      return
    }

    setState((prev) => ({
      ...prev,
      drafts: prev.drafts.filter((a) => a.id !== deleteTarget.id),
    }))
    setDeleteTarget(null)
  }

  const loading = Boolean(user && state.userId !== user.id)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Drafts"
        description="Unpublished drafts saved in your workspace."
        action={
          <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
            <PenSquare className="h-4 w-4" aria-hidden="true" />
            Start new draft
          </Link>
        }
      />

      {state.error && <AuthStatusAlert variant="error" message={state.error} />}

      {loading ? (
        <Card className="p-10">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            Loading your drafts...
          </div>
        </Card>
      ) : state.drafts.length === 0 ? (
        <EmptyState
          icon={FileEdit}
          title="No drafts right now"
          description="Start a new draft to begin writing your next article."
          action={
            <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants()}>
              <PenSquare className="h-4 w-4" aria-hidden="true" />
              Create draft
            </Link>
          }
        />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {state.drafts.map((draft) => (
            <div
              key={draft.id}
              className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <Link
                  href={`${ROUTES.dashboardArticles}/${draft.id}/edit`}
                  className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                >
                  {draft.title}
                </Link>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="warning">Draft</Badge>
                  <span>{draft.publication_name ?? 'Personal blog'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatDate(draft.updated_at)}</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  href={`${ROUTES.dashboardArticles}/${draft.id}/edit`}
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                >
                  <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Continue writing
                </Link>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete ${draft.title}`}
                  onClick={() => setDeleteTarget(draft)}
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete draft "${deleteTarget?.title ?? 'draft'}"?`}
        description="This permanently removes the draft."
        confirmLabel="Delete draft"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
