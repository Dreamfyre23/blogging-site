'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  CornerDownRight,
  EyeOff,
  Hand,
  Heart,
  Loader2,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { useToast } from '@/components/feedback/useToast'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  createComment,
  deleteComment,
  listArticleComments,
  moderateComment,
  setCommentReaction,
  updateComment,
} from '@/features/engagement/services/engagementService'
import type { EngagementComment } from '@/features/engagement/types'
import { ROUTES } from '@/lib/routes'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import type { CommentStatus, ReactionType } from '@/types/database.types'
import { formatDate } from '@/utils/format'

interface CommentsSectionProps {
  articleId: string
  articleAuthorId: string
  publicationId?: string | null
}

export function CommentsSection({
  articleId,
  articleAuthorId,
  publicationId = null,
}: CommentsSectionProps) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const { notify } = useToast()

  const [roots, setRoots] = useState<EngagementComment[]>([])
  const [totalRoots, setTotalRoots] = useState(0)
  const [totalPublished, setTotalPublished] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [pubModAllowed, setPubModAllowed] = useState(false)
  const canModerate = Boolean(user && (user.id === articleAuthorId || pubModAllowed))

  const [newContent, setNewContent] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [replyingToId, setReplyingToId] = useState<string | null>(null)
  const [replyContent, setReplyContent] = useState('')
  const [replySubmitting, setReplySubmitting] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [editSaving, setEditSaving] = useState(false)

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const pageSize = 15

  const loadComments = useCallback(
    async (targetPage: number) => {
      setLoadError(null)
      try {
        const res = await listArticleComments(articleId, { page: targetPage, pageSize })
        setRoots(res.roots)
        setTotalRoots(res.totalRoots)
        setTotalPublished(res.totalPublished)
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load comments.')
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [articleId],
  )

  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    listArticleComments(articleId, { page, pageSize })
      .then((res) => {
        if (cancelled) return
        setRoots(res.roots)
        setTotalRoots(res.totalRoots)
        setTotalPublished(res.totalPublished)
        setLoadError(null)
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load comments.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
          setLoadingMore(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [articleId, authLoading, isAuthenticated, page])

  useEffect(() => {
    if (!user || user.id === articleAuthorId || !publicationId || !supabase) {
      return
    }
    let cancelled = false
    supabase
      .from('publication_members')
      .select('role')
      .eq('publication_id', publicationId)
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        setPubModAllowed(Boolean(data && ['owner', 'admin', 'editor'].includes(data.role)))
      })
    return () => {
      cancelled = true
    }
  }, [articleAuthorId, publicationId, user])

  async function handleCreateRoot(e: React.FormEvent) {
    e.preventDefault()
    if (!isAuthenticated || submitting) return
    setSubmitting(true)
    try {
      await createComment(articleId, newContent, null)
      setNewContent('')
      await loadComments(page)
      notify({ title: 'Comment posted', variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not post comment',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCreateReply(parentId: string) {
    if (!isAuthenticated || replySubmitting) return
    setReplySubmitting(true)
    try {
      await createComment(articleId, replyContent, parentId)
      setReplyContent('')
      setReplyingToId(null)
      await loadComments(page)
      notify({ title: 'Reply posted', variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not post reply',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setReplySubmitting(false)
    }
  }

  async function handleSaveEdit(commentId: string) {
    if (editSaving) return
    setEditSaving(true)
    try {
      await updateComment(commentId, editContent)
      setEditingId(null)
      setEditContent('')
      await loadComments(page)
      notify({ title: 'Comment updated', variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not update comment',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setEditSaving(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTargetId || deleting) return
    setDeleting(true)
    try {
      await deleteComment(deleteTargetId)
      setDeleteTargetId(null)
      await loadComments(page)
      notify({ title: 'Comment deleted', variant: 'success' })
    } catch (err) {
      notify({
        title: 'Could not delete comment',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setDeleting(false)
    }
  }

  async function handleModerate(commentId: string, nextStatus: CommentStatus) {
    try {
      await moderateComment(commentId, nextStatus)
      await loadComments(page)
      notify({
        title: nextStatus === 'hidden' ? 'Comment hidden' : 'Comment restored',
        variant: 'success',
      })
    } catch (err) {
      notify({
        title: 'Moderation failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  async function handleReact(comment: EngagementComment, type: ReactionType) {
    if (!isAuthenticated) {
      notify({ title: 'Sign in to react to comments', variant: 'info' })
      return
    }
    const nextReaction: ReactionType | null = comment.viewer_reaction === type ? null : type
    try {
      await setCommentReaction(comment.id, nextReaction)
      await loadComments(page)
    } catch (err) {
      notify({
        title: 'Could not update reaction',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  function renderCommentNode(comment: EngagementComment, depth = 0) {
    const isAuthor = Boolean(user && user.id === comment.author.id)
    const isDeleted = comment.status === 'deleted'
    const isHidden = comment.status === 'hidden'
    const visualDepth = Math.min(depth, 2)

    return (
      <div
        key={comment.id}
        className={cn(
          'space-y-3',
          visualDepth > 0 && 'ml-4 border-l-2 border-border/70 pl-4 sm:ml-6',
        )}
      >
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Link href={`/@${comment.author.username}`}>
                <Avatar
                  name={comment.author.display_name}
                  src={comment.author.avatar_url ?? undefined}
                  size="sm"
                />
              </Link>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/@${comment.author.username}`}
                    className="text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {comment.author.display_name}
                  </Link>
                  <span className="text-xs text-muted-foreground">@{comment.author.username}</span>
                  {comment.author.id === articleAuthorId && (
                    <Badge variant="secondary" className="text-[11px]">
                      Author
                    </Badge>
                  )}
                  {isHidden && <Badge variant="warning">Hidden</Badge>}
                  {comment.status === 'pending' && <Badge variant="outline">Pending</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatDate(comment.created_at)}
                  {comment.edited_at && !isDeleted ? ' (edited)' : ''}
                </p>
              </div>
            </div>

            {!isDeleted && (isAuthor || canModerate) && (
              <div className="flex items-center gap-1">
                {isAuthor && !isHidden && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(comment.id)
                      setEditContent(comment.content)
                    }}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Edit comment"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                {canModerate && (
                  <button
                    type="button"
                    onClick={() =>
                      handleModerate(comment.id, isHidden ? 'published' : 'hidden')
                    }
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={isHidden ? 'Restore comment' : 'Hide comment'}
                    title={isHidden ? 'Restore comment' : 'Hide comment'}
                  >
                    {isHidden ? (
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDeleteTargetId(comment.id)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label="Delete comment"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <div className="mt-3">
            {editingId === comment.id ? (
              <div className="space-y-2">
                <Textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  maxLength={4000}
                  rows={3}
                />
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingId(null)
                      setEditContent('')
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={editSaving || !editContent.trim()}
                    onClick={() => handleSaveEdit(comment.id)}
                  >
                    {editSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Save changes
                  </Button>
                </div>
              </div>
            ) : isDeleted ? (
              <p className="text-sm italic text-muted-foreground">[Comment deleted]</p>
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                {comment.content}
              </p>
            )}
          </div>

          {!isDeleted && !isHidden && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => handleReact(comment, 'like')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-muted hover:text-foreground',
                  comment.viewer_reaction === 'like' && 'bg-destructive/10 font-medium text-destructive',
                )}
              >
                <Heart
                  className={cn('h-3.5 w-3.5', comment.viewer_reaction === 'like' && 'fill-current')}
                  aria-hidden="true"
                />
                <span className="tabular-nums">{comment.like_count}</span>
              </button>

              <button
                type="button"
                onClick={() => handleReact(comment, 'clap')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-muted hover:text-foreground',
                  comment.viewer_reaction === 'clap' &&
                    'bg-amber-500/10 font-medium text-amber-600 dark:text-amber-400',
                )}
              >
                <Hand
                  className={cn('h-3.5 w-3.5', comment.viewer_reaction === 'clap' && 'fill-current')}
                  aria-hidden="true"
                />
                <span className="tabular-nums">{comment.clap_count}</span>
              </button>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setReplyingToId(replyingToId === comment.id ? null : comment.id)
                    setReplyContent('')
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-muted hover:text-foreground"
                >
                  <CornerDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reply</span>
                </button>
              )}

              {comment.reply_count > 0 && (
                <span className="ml-auto text-muted-foreground tabular-nums">
                  {comment.reply_count} {comment.reply_count === 1 ? 'reply' : 'replies'}
                </span>
              )}
            </div>
          )}

          {replyingToId === comment.id && (
            <div className="mt-3 space-y-2 border-t border-border pt-3">
              <Textarea
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder={`Reply to @${comment.author.username}…`}
                maxLength={4000}
                rows={2}
              />
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setReplyingToId(null)
                    setReplyContent('')
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={replySubmitting || !replyContent.trim()}
                  onClick={() => handleCreateReply(comment.id)}
                >
                  {replySubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Post reply
                </Button>
              </div>
            </div>
          )}
        </div>

        {comment.replies.length > 0 && (
          <div className="space-y-3">
            {comment.replies.map((reply) => renderCommentNode(reply, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <section id="comments" className="mt-10 scroll-mt-24 space-y-6 border-t border-border pt-8">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Discussion ({totalPublished})
        </h2>
      </div>

      {isAuthenticated ? (
        <form onSubmit={handleCreateRoot} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <Textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Share a thoughtful response…"
            maxLength={4000}
            rows={3}
            disabled={submitting}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground tabular-nums">
              {newContent.length}/4000
            </span>
            <Button type="submit" size="sm" disabled={submitting || !newContent.trim()}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              Post comment
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-4">
          <p className="text-sm text-muted-foreground">
            Sign in to join the conversation, reply to threads, or react to comments.
          </p>
          <div className="flex items-center gap-2">
            <Link href={ROUTES.login} className={buttonVariants({ size: 'sm' })}>
              Sign in
            </Link>
            <Link href={ROUTES.signup} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Create account
            </Link>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          Loading discussion…
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {loadError}
        </div>
      ) : roots.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Be the first reader to start a discussion on this article."
        />
      ) : (
        <div className="space-y-4">
          {roots.map((root) => renderCommentNode(root, 0))}
          {roots.length < totalRoots && (
            <div className="pt-2 text-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMore}
                onClick={() => setPage((p) => p + 1)}
              >
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Load more comments ({totalRoots - roots.length} remaining)
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete comment?"
        description="This removes the comment text while preserving any replies underneath."
        confirmLabel="Delete comment"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </section>
  )
}
