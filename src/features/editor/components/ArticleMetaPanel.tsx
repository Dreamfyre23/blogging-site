'use client'

import { useEffect, useState, type KeyboardEvent } from 'react'
import { History, Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ImageUploadField } from '@/features/publications/components/ImageUploadField'
import {
  getArticleRevisions,
  getPublicationCategories,
  type ArticleRevisionRecord,
  type PublicationCategoryOption,
} from '@/features/articles/services/publishingService'
import { normalizeTagList } from '@/features/editor/utils/slug'
import { ROLE_META } from '@/features/publications/utils/validation'
import { deleteArticleImageByUrl, uploadArticleImage } from '@/lib/storage'
import { formatDate } from '@/utils/format'
import type { ArticleVisibility } from '@/types/database.types'
import type { PublicationWithRole } from '@/features/publications/types'

interface ArticleMetaPanelProps {
  open: boolean
  articleId: string | null
  userId: string
  slug: string
  excerpt: string
  coverImageUrl: string | null
  publicationId: string | null
  categoryId: string | null
  visibility: ArticleVisibility
  publications: PublicationWithRole[]
  tags: string[]
  seoTitle: string
  seoDescription: string
  canonicalUrl: string
  onChange: (patch: {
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
  }) => void
  onClose: () => void
}

export function ArticleMetaPanel({
  open,
  articleId,
  userId,
  slug,
  excerpt,
  coverImageUrl,
  publicationId,
  categoryId,
  visibility,
  publications,
  tags,
  seoTitle,
  seoDescription,
  canonicalUrl,
  onChange,
  onClose,
}: ArticleMetaPanelProps) {
  const [tagInput, setTagInput] = useState('')
  const [uploadingCover, setUploadingCover] = useState(false)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [categoriesState, setCategoriesState] = useState<{
    pubId: string | null
    items: PublicationCategoryOption[]
  }>({ pubId: null, items: [] })
  const [revisionsState, setRevisionsState] = useState<{
    articleId: string | null
    items: ArticleRevisionRecord[]
  }>({ articleId: null, items: [] })

  useEffect(() => {
    if (!open || !publicationId) return
    let active = true
    void getPublicationCategories(publicationId).then((items) => {
      if (active) setCategoriesState({ pubId: publicationId, items })
    })
    return () => {
      active = false
    }
  }, [open, publicationId])

  useEffect(() => {
    if (!open || !articleId) return
    let active = true
    void getArticleRevisions(articleId).then(({ revisions }) => {
      if (active) setRevisionsState({ articleId, items: revisions })
    })
    return () => {
      active = false
    }
  }, [articleId, open])

  if (!open) return null

  const categories = publicationId && categoriesState.pubId === publicationId ? categoriesState.items : []
  const revisions = articleId && revisionsState.articleId === articleId ? revisionsState.items : []

  function addTag() {
    const trimmed = tagInput.trim()
    if (!trimmed) return
    const next = normalizeTagList([...tags, trimmed]).slice(0, 8)
    onChange({ tags: next })
    setTagInput('')
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addTag()
    }
  }

  async function handleCoverUpload(file: File) {
    setCoverError(null)
    setUploadingCover(true)
    const previousUrl = coverImageUrl
    const result = await uploadArticleImage(userId, 'cover', file)
    setUploadingCover(false)

    if (result.error || !result.publicUrl) {
      setCoverError(result.error ?? 'Unable to upload cover image.')
      return
    }

    onChange({ coverImageUrl: result.publicUrl })
    if (previousUrl) {
      await deleteArticleImageByUrl(previousUrl)
    }
  }

  async function handleCoverRemove() {
    const previousUrl = coverImageUrl
    onChange({ coverImageUrl: null })
    if (previousUrl) {
      await deleteArticleImageByUrl(previousUrl)
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-foreground/25 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Publishing settings"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
          <h2 className="text-sm font-semibold text-foreground">Publishing settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label="Close settings panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <ImageUploadField
            id="article-cover-upload"
            label="Cover image"
            description="Displayed above the article and in feed cards."
            previewUrl={coverImageUrl}
            aspect="banner"
            uploading={uploadingCover}
            error={coverError}
            onFileSelect={(file) => void handleCoverUpload(file)}
            onRemove={() => void handleCoverRemove()}
          />

          <div className="space-y-1.5">
            <label htmlFor="meta-slug" className="text-sm font-medium text-foreground">
              URL slug
            </label>
            <Input
              id="meta-slug"
              value={slug}
              onChange={(e) => onChange({ slug: e.target.value.toLowerCase() })}
              placeholder="my-article-title"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="meta-visibility" className="text-sm font-medium text-foreground">
              Visibility
            </label>
            <select
              id="meta-visibility"
              value={visibility}
              onChange={(e) => onChange({ visibility: e.target.value as ArticleVisibility })}
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="public">Public — appears in public discovery</option>
              <option value="unlisted">Unlisted — hidden from public feeds</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="meta-publication" className="text-sm font-medium text-foreground">
              Publication
            </label>
            <select
              id="meta-publication"
              value={publicationId ?? ''}
              onChange={(e) =>
                onChange({ publicationId: e.target.value || null, categoryId: null })
              }
              className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="">Independent (Personal blog)</option>
              {publications.map(({ publication, role }) => (
                <option key={publication.id} value={publication.id}>
                  {publication.name} ({ROLE_META[role].label})
                </option>
              ))}
            </select>
          </div>

          {publicationId && (
            <div className="space-y-1.5">
              <label htmlFor="meta-category" className="text-sm font-medium text-foreground">
                Category
              </label>
              <select
                id="meta-category"
                value={categoryId ?? ''}
                onChange={(e) => onChange({ categoryId: e.target.value || null })}
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
              >
                <option value="">No category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {categories.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  This publication has no categories yet.
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="meta-excerpt" className="text-sm font-medium text-foreground">
                Subtitle / Excerpt
              </label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {excerpt.length}/600
              </span>
            </div>
            <Textarea
              id="meta-excerpt"
              value={excerpt}
              onChange={(e) => onChange({ excerpt: e.target.value })}
              placeholder="Short summary shown in previews and feeds..."
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="meta-tags" className="text-sm font-medium text-foreground">
              Tags <span className="font-normal text-muted-foreground">({tags.length}/8)</span>
            </label>
            <div className="flex gap-2">
              <Input
                id="meta-tags"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder="Add a tag and press Enter"
              />
              <Button type="button" variant="outline" size="icon" onClick={addTag} aria-label="Add tag">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="gap-1 pr-1.5">
                    {tag}
                    <button
                      type="button"
                      onClick={() => onChange({ tags: tags.filter((item) => item !== tag) })}
                      aria-label={`Remove tag ${tag}`}
                      className="rounded-full p-0.5 hover:bg-foreground/10 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-border pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              SEO metadata (optional)
            </h3>

            <div className="space-y-1.5">
              <label htmlFor="meta-seo-title" className="text-sm font-medium text-foreground">
                SEO title
              </label>
              <Input
                id="meta-seo-title"
                value={seoTitle}
                onChange={(e) => onChange({ seoTitle: e.target.value })}
                placeholder="Optional search engine title"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="meta-seo-desc" className="text-sm font-medium text-foreground">
                SEO description
              </label>
              <Textarea
                id="meta-seo-desc"
                value={seoDescription}
                onChange={(e) => onChange({ seoDescription: e.target.value })}
                placeholder="Optional meta description (max 320 characters)"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="meta-canonical" className="text-sm font-medium text-foreground">
                Canonical URL
              </label>
              <Input
                id="meta-canonical"
                type="url"
                value={canonicalUrl}
                onChange={(e) => onChange({ canonicalUrl: e.target.value })}
                placeholder="https://original-source.com/post"
              />
            </div>
          </div>

          {/* Revision history (private, read-only) */}
          {articleId && (
            <div className="space-y-3 border-t border-border pt-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                Revision history ({revisions.length})
              </div>
              {revisions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Snapshots are saved automatically on status changes and every 5 minutes during edits.
                </p>
              ) : (
                <ul className="space-y-2">
                  {revisions.slice(0, 8).map((rev) => (
                    <li
                      key={rev.id}
                      className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
                    >
                      <p className="truncate font-medium text-foreground">{rev.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {rev.editor_name ?? 'Author'} · {formatDate(rev.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
