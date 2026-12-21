'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { JSONContent } from '@tiptap/core'
import { ImagePlus, Loader2, MessageSquareWarning, X } from 'lucide-react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { EmptyState } from '@/components/common/EmptyState'
import { useToast } from '@/components/feedback/useToast'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import {
  PublishConfirmDialog,
  type PublishDialogMode,
} from '@/features/articles/components/PublishConfirmDialog'
import {
  canPublishDirectly,
  canReviewSubmissions,
  isArticleSlugAvailable,
  publishArticleNow,
  requestArticleChanges,
  scheduleArticle,
  submitArticleForReview,
  validateBeforePublish,
} from '@/features/articles/services/publishingService'
import { EditorTopBar } from '@/features/editor/components/EditorTopBar'
import { RichTextEditor } from '@/features/editor/components/RichTextEditor'
import { ArticleMetaPanel } from '@/features/editor/components/ArticleMetaPanel'
import { ArticlePreview } from '@/features/editor/components/ArticlePreview'
import { useAutosave } from '@/features/editor/hooks/useAutosave'
import {
  getArticleForEdit,
  type SaveDraftPayload,
} from '@/features/editor/services/articleEditorService'
import { EMPTY_TIPTAP_DOC, slugifyArticleTitle } from '@/features/editor/utils/slug'
import { getMyPublications } from '@/features/publications/services/publicationService'
import { deleteArticleImageByUrl, uploadArticleImage } from '@/lib/storage'
import { ROUTES } from '@/lib/routes'
import type { ArticleStatus, ArticleVisibility } from '@/types/database.types'
import type { ArticleDraftState, EditorStats } from '@/features/editor/types'
import type { PublicationWithRole } from '@/features/publications/types'

function buildEmptyDraft(): ArticleDraftState {
  return {
    id: null,
    title: '',
    slug: '',
    excerpt: '',
    content: EMPTY_TIPTAP_DOC,
    coverImageUrl: null,
    publicationId: null,
    categoryId: null,
    tags: [],
    seoTitle: '',
    seoDescription: '',
    canonicalUrl: '',
    status: 'draft',
    visibility: 'public',
    scheduledAt: null,
    publishedAt: null,
    reviewNote: null,
    authorId: null,
    updatedAt: null,
  }
}

interface EditorWorkspaceProps {
  initialDraft: ArticleDraftState
  userId: string
  authorName: string
  authorUsername: string
  authorAvatarUrl: string | null
  publications: PublicationWithRole[]
}

function EditorWorkspace({
  initialDraft,
  userId,
  authorName,
  authorUsername,
  authorAvatarUrl,
  publications,
}: EditorWorkspaceProps) {
  const router = useRouter()
  const { notify } = useToast()

  const [articleId, setArticleId] = useState<string | null>(initialDraft.id)
  const [articleStatus, setArticleStatus] = useState<ArticleStatus>(initialDraft.status)
  const [title, setTitle] = useState(initialDraft.title)
  const [slug, setSlug] = useState(initialDraft.slug)
  const [slugTouched, setSlugTouched] = useState(Boolean(initialDraft.id))
  const [excerpt, setExcerpt] = useState(initialDraft.excerpt)
  const [content, setContent] = useState<JSONContent>(initialDraft.content)
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(initialDraft.coverImageUrl)
  const [publicationId, setPublicationId] = useState<string | null>(initialDraft.publicationId)
  const [categoryId, setCategoryId] = useState<string | null>(initialDraft.categoryId)
  const [visibility, setVisibility] = useState<ArticleVisibility>(initialDraft.visibility)
  const [scheduledAt, setScheduledAt] = useState<string | null>(initialDraft.scheduledAt)
  const [reviewNote, setReviewNote] = useState<string | null>(initialDraft.reviewNote)
  const [tags, setTags] = useState<string[]>(initialDraft.tags)
  const [seoTitle, setSeoTitle] = useState(initialDraft.seoTitle)
  const [seoDescription, setSeoDescription] = useState(initialDraft.seoDescription)
  const [canonicalUrl, setCanonicalUrl] = useState(initialDraft.canonicalUrl)
  const [isDirty, setIsDirty] = useState(false)
  const [isPreview, setIsPreview] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [stats, setStats] = useState<EditorStats>({
    words: 0,
    characters: 0,
    readingTimeMinutes: 1,
  })
  const [dialogState, setDialogState] = useState<{
    open: boolean
    mode: PublishDialogMode
    error: string | null
    submitting: boolean
  }>({ open: false, mode: 'publish', error: null, submitting: false })

  const payload = useMemo<SaveDraftPayload>(
    () => ({
      title,
      slug: slug.trim() || slugifyArticleTitle(title),
      excerpt,
      content,
      coverImageUrl,
      publicationId,
      categoryId,
      visibility,
      tags,
      seoTitle,
      seoDescription,
      canonicalUrl,
    }),
    [
      canonicalUrl,
      categoryId,
      content,
      coverImageUrl,
      excerpt,
      publicationId,
      seoDescription,
      seoTitle,
      slug,
      tags,
      title,
      visibility,
    ],
  )

  const handleCreated = useCallback((newId: string, savedSlug: string) => {
    setArticleId(newId)
    setSlug(savedSlug)
    setSlugTouched(true)
    setIsDirty(false)
    window.history.replaceState(null, '', `/dashboard/articles/${newId}/edit`)
  }, [])

  const handleSaved = useCallback(() => {
    setIsDirty(false)
  }, [])

  const { status: saveStatus, error, warning, lastSavedAt, saveNow } = useAutosave({
    articleId,
    payload,
    enabled: true,
    isDirty,
    onCreated: handleCreated,
    onSaved: handleSaved,
  })

  const selectedPublication = publications.find((p) => p.publication.id === publicationId)
  const roleInSelectedPub = selectedPublication?.role ?? null
  const canPublish = canPublishDirectly(publicationId, roleInSelectedPub)
  const canReview = canReviewSubmissions(roleInSelectedPub)

  function handleBack() {
    if (isDirty) {
      const leave = window.confirm('You have unsaved changes. Leave the editor anyway?')
      if (!leave) return
    }
    router.push(ROUTES.dashboardArticles)
  }

  function handleTitleChange(value: string) {
    setTitle(value)
    if (!slugTouched) {
      setSlug(slugifyArticleTitle(value))
    }
    setIsDirty(true)
  }

  function handleMetaChange(patch: {
    slug?: string
    excerpt?: string
    coverImageUrl?: string | null
    publicationId?: string | null
    categoryId?: string | null
    visibility?: ArticleVisibility
    tags?: string[]
    seoTitle?: string
    seoDescription?: string
    canonicalUrl?: string
  }) {
    if (patch.slug !== undefined) {
      setSlugTouched(true)
      setSlug(patch.slug)
    }
    if (patch.excerpt !== undefined) setExcerpt(patch.excerpt)
    if (patch.coverImageUrl !== undefined) setCoverImageUrl(patch.coverImageUrl)
    if (patch.publicationId !== undefined) setPublicationId(patch.publicationId)
    if (patch.categoryId !== undefined) setCategoryId(patch.categoryId)
    if (patch.visibility !== undefined) setVisibility(patch.visibility)
    if (patch.tags !== undefined) setTags(patch.tags)
    if (patch.seoTitle !== undefined) setSeoTitle(patch.seoTitle)
    if (patch.seoDescription !== undefined) setSeoDescription(patch.seoDescription)
    if (patch.canonicalUrl !== undefined) setCanonicalUrl(patch.canonicalUrl)
    setIsDirty(true)
  }

  async function handleQuickCoverFile(file: File) {
    setCoverError(null)
    setUploadingCover(true)
    const previousUrl = coverImageUrl
    const result = await uploadArticleImage(userId, 'cover', file)
    setUploadingCover(false)
    if (result.error || !result.publicUrl) {
      setCoverError(result.error ?? 'Failed to upload cover image.')
      return
    }
    setCoverImageUrl(result.publicUrl)
    setIsDirty(true)
    if (previousUrl) {
      await deleteArticleImageByUrl(previousUrl)
    }
  }

  async function openPrimaryDialog() {
    const validationError = validateBeforePublish({
      title,
      slug: payload.slug,
      content,
      visibility,
    })
    if (validationError) {
      notify({ title: 'Cannot proceed yet', description: validationError, variant: 'error' })
      return
    }

    // Ensure draft exists on server before changing status
    if (!articleId || isDirty) {
      await saveNow()
    }

    const mode: PublishDialogMode =
      articleStatus === 'pending_review' && canReview
        ? 'approve'
        : canPublish
          ? 'publish'
          : 'submit_review'

    setDialogState({ open: true, mode, error: null, submitting: false })
  }

  async function handleDialogConfirm(options: {
    mode: PublishDialogMode
    visibility: ArticleVisibility
    scheduledAt?: string
    reviewNote?: string
  }) {
    if (!articleId) {
      setDialogState((prev) => ({
        ...prev,
        error: 'Please save the draft first before publishing.',
      }))
      return
    }

    setDialogState((prev) => ({ ...prev, submitting: true, error: null }))

    // Verify slug uniqueness before publishing or scheduling
    if (options.mode === 'publish' || options.mode === 'schedule' || options.mode === 'approve') {
      const slugCheck = await isArticleSlugAvailable(
        payload.slug,
        { publicationId, authorId: initialDraft.authorId ?? userId },
        articleId,
      )
      if (!slugCheck.available) {
        setDialogState((prev) => ({
          ...prev,
          submitting: false,
          error: slugCheck.error ?? 'That URL slug is already in use. Update it in Settings.',
        }))
        return
      }
    }

    if (options.mode === 'publish' || options.mode === 'approve') {
      const res = await publishArticleNow(articleId, options.visibility)
      if (res.error) {
        setDialogState((prev) => ({ ...prev, submitting: false, error: res.error ?? null }))
        notify({ title: 'Publishing failed', description: res.error, variant: 'error' })
        return
      }
      setArticleStatus('published')
      setVisibility(options.visibility)
      setScheduledAt(null)
      setReviewNote(null)
      setDialogState({ open: false, mode: 'publish', error: null, submitting: false })
      notify({
        title: options.mode === 'approve' ? 'Article approved & published' : 'Article published',
        description:
          options.visibility === 'unlisted'
            ? 'Published as unlisted (hidden from public discovery).'
            : 'Your article is now live.',
        variant: 'success',
      })
      return
    }

    if (options.mode === 'schedule' && options.scheduledAt) {
      const res = await scheduleArticle(articleId, options.scheduledAt, options.visibility)
      if (res.error) {
        setDialogState((prev) => ({ ...prev, submitting: false, error: res.error ?? null }))
        notify({ title: 'Scheduling failed', description: res.error, variant: 'error' })
        return
      }
      setArticleStatus('scheduled')
      setVisibility(options.visibility)
      setScheduledAt(options.scheduledAt)
      setDialogState({ open: false, mode: 'schedule', error: null, submitting: false })
      notify({
        title: 'Article scheduled',
        description: 'Supabase Cron will publish it automatically when due.',
        variant: 'success',
      })
      return
    }

    if (options.mode === 'submit_review') {
      const res = await submitArticleForReview(articleId)
      if (res.error) {
        setDialogState((prev) => ({ ...prev, submitting: false, error: res.error ?? null }))
        notify({ title: 'Submission failed', description: res.error, variant: 'error' })
        return
      }
      setArticleStatus('pending_review')
      setReviewNote(null)
      setDialogState({ open: false, mode: 'submit_review', error: null, submitting: false })
      notify({
        title: 'Submitted for review',
        description: 'An editor will review your submission soon.',
        variant: 'success',
      })
      return
    }

    if (options.mode === 'request_changes') {
      const res = await requestArticleChanges(articleId, options.reviewNote ?? '')
      if (res.error) {
        setDialogState((prev) => ({ ...prev, submitting: false, error: res.error ?? null }))
        return
      }
      setArticleStatus('draft')
      setReviewNote(options.reviewNote || 'Changes requested by editor.')
      setDialogState({ open: false, mode: 'request_changes', error: null, submitting: false })
      notify({
        title: 'Changes requested',
        description: 'The article has been returned to draft status.',
        variant: 'info',
      })
    }
  }

  const editorHeaderSlot = (
    <div className="mb-6 space-y-4">
      {reviewNote && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-muted p-3.5 text-xs text-warning">
          <MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Editor feedback</p>
            <p className="mt-0.5">{reviewNote}</p>
          </div>
        </div>
      )}

      {coverImageUrl ? (
        <div className="group relative aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-muted">
          <img src={coverImageUrl} alt="Article cover" className="h-full w-full object-cover" />
          <div className="absolute right-3 top-3 flex gap-1.5 opacity-95">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-lg bg-background/90 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-background cursor-pointer"
            >
              Change cover
            </button>
            <button
              type="button"
              onClick={() => {
                const prev = coverImageUrl
                setCoverImageUrl(null)
                setIsDirty(true)
                void deleteArticleImageByUrl(prev)
              }}
              aria-label="Remove cover image"
              className="rounded-lg bg-background/90 p-1.5 text-muted-foreground shadow-sm hover:bg-background hover:text-destructive cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer">
            {uploadingCover ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Add cover image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              disabled={uploadingCover}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void handleQuickCoverFile(file)
              }}
            />
          </label>
          {selectedPublication && (
            <Badge variant="outline">{selectedPublication.publication.name}</Badge>
          )}
          {coverError && <span className="text-xs text-destructive">{coverError}</span>}
        </div>
      )}

      <input
        type="text"
        value={title}
        onChange={(e) => handleTitleChange(e.target.value)}
        placeholder="Article title..."
        aria-label="Article title"
        className="w-full bg-transparent text-3xl font-bold leading-tight tracking-tight text-foreground placeholder:text-muted-foreground/50 focus:outline-none sm:text-4xl"
      />

      <textarea
        rows={2}
        value={excerpt}
        onChange={(e) => {
          setExcerpt(e.target.value)
          setIsDirty(true)
        }}
        placeholder="Add a short subtitle or excerpt..."
        aria-label="Article subtitle or excerpt"
        className="w-full resize-none bg-transparent text-lg leading-relaxed text-muted-foreground placeholder:text-muted-foreground/50 focus:outline-none"
      />

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <Badge key={tag} variant="outline" className="text-xs">
              #{tag}
            </Badge>
          ))}
        </div>
      )}

      <div className="border-b border-border pt-1" />
    </div>
  )

  return (
    <div className="min-h-screen bg-background text-foreground">
      <EditorTopBar
        articleStatus={articleStatus}
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        isPreview={isPreview}
        canPublish={canPublish}
        canReview={canReview}
        onBack={handleBack}
        onSaveDraft={() => void saveNow()}
        onTogglePreview={() => setIsPreview((prev) => !prev)}
        onOpenSettings={() => setSettingsOpen(true)}
        onPrimaryAction={() => void openPrimaryDialog()}
        onRequestChanges={() =>
          setDialogState({ open: true, mode: 'request_changes', error: null, submitting: false })
        }
      />

      {(error || warning) && (
        <div className="mx-auto max-w-[740px] px-4 pt-4 sm:px-6 space-y-2">
          {error && <AuthStatusAlert variant="error" message={error} />}
          {warning && <AuthStatusAlert variant="info" message={warning} />}
        </div>
      )}

      {isPreview ? (
        <ArticlePreview
          title={title}
          excerpt={excerpt}
          coverImageUrl={coverImageUrl}
          content={content}
          tags={tags}
          readingTimeMinutes={stats.readingTimeMinutes}
          authorName={authorName}
          authorUsername={authorUsername}
          authorAvatarUrl={authorAvatarUrl}
          publicationName={selectedPublication?.publication.name ?? null}
        />
      ) : (
        <RichTextEditor
          initialContent={initialDraft.content}
          userId={userId}
          headerSlot={editorHeaderSlot}
          onStatsReady={setStats}
          onChange={(nextContent, nextStats) => {
            setContent(nextContent)
            setStats(nextStats)
            setIsDirty(true)
          }}
        />
      )}

      <ArticleMetaPanel
        open={settingsOpen}
        articleId={articleId}
        userId={userId}
        slug={slug}
        excerpt={excerpt}
        coverImageUrl={coverImageUrl}
        publicationId={publicationId}
        categoryId={categoryId}
        visibility={visibility}
        publications={publications}
        tags={tags}
        seoTitle={seoTitle}
        seoDescription={seoDescription}
        canonicalUrl={canonicalUrl}
        onChange={handleMetaChange}
        onClose={() => setSettingsOpen(false)}
      />

      <PublishConfirmDialog
        key={`${dialogState.open}:${dialogState.mode}`}
        open={dialogState.open}
        mode={dialogState.mode}
        title={title}
        slug={payload.slug}
        visibility={visibility}
        publicationName={selectedPublication?.publication.name ?? null}
        initialScheduledAt={scheduledAt}
        loading={dialogState.submitting}
        error={dialogState.error}
        onConfirm={(opts) => void handleDialogConfirm(opts)}
        onCancel={() =>
          setDialogState({ open: false, mode: 'publish', error: null, submitting: false })
        }
      />
    </div>
  )
}

export function ArticleEditorPage() {
  const params = useParams<{ articleId?: string }>()
  const articleId = params?.articleId
  const { user, profile } = useAuth()
  const [state, setState] = useState<{
    key: string | null
    draft: ArticleDraftState | null
    publications: PublicationWithRole[]
    notFound: boolean
    error: string | null
  }>({
    key: null,
    draft: null,
    publications: [],
    notFound: false,
    error: null,
  })

  const currentKey = user ? `${user.id}:${articleId ?? 'new'}` : null

  useEffect(() => {
    if (!user) return
    let active = true

    async function load() {
      const pubsRes = await getMyPublications(user!.id)
      if (!articleId) {
        if (!active) return
        setState({
          key: `${user!.id}:new`,
          draft: buildEmptyDraft(),
          publications: pubsRes.items,
          notFound: false,
          error: null,
        })
        return
      }

      const draftRes = await getArticleForEdit(articleId)
      if (!active) return
      setState({
        key: `${user!.id}:${articleId}`,
        draft: draftRes.draft,
        publications: pubsRes.items,
        notFound: Boolean(draftRes.notFound),
        error: draftRes.error ?? null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [articleId, user])

  if (!user || !currentKey || state.key !== currentKey) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        Loading editor...
      </div>
    )
  }

  if (state.notFound || state.error || !state.draft) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-6">
        <EmptyState
          icon={ImagePlus}
          title={state.notFound ? 'Article not found' : 'Unable to open editor'}
          description={
            state.error ?? 'You may not have permission to edit this article or it was deleted.'
          }
          action={
            <Link href={ROUTES.dashboardArticles} className={buttonVariants({ variant: 'outline' })}>
              Back to articles
            </Link>
          }
        />
      </div>
    )
  }

  const authorName = profile?.display_name || user.email?.split('@')[0] || 'Author'
  const authorUsername = profile?.username || 'author'

  return (
    <EditorWorkspace
      key={state.key}
      initialDraft={state.draft}
      userId={user.id}
      authorName={authorName}
      authorUsername={authorUsername}
      authorAvatarUrl={profile?.avatar_url ?? null}
      publications={state.publications}
    />
  )
}
