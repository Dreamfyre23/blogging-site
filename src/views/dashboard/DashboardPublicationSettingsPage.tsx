'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, Loader2, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { validateOptionalUrl } from '@/features/auth/utils/validation'
import { ImageUploadField } from '@/features/publications/components/ImageUploadField'
import { PublicationNavHeader } from '@/features/publications/components/PublicationNavHeader'
import {
  deletePublication,
  getPublicationForMember,
  updatePublication,
  updatePublicationImage,
} from '@/features/publications/services/publicationService'
import {
  canDeletePublication,
  canEditPublication,
  validatePublicationDescription,
  validatePublicationName,
  validatePublicationSlug,
} from '@/features/publications/utils/validation'
import { deletePublicationAssetByUrl, uploadPublicationAsset } from '@/lib/storage'
import { ROUTES } from '@/lib/routes'
import type { PublicationRecord, PublicationWithRole } from '@/features/publications/types'

interface SettingsFormProps {
  publication: PublicationRecord
  canEdit: boolean
  canDelete: boolean
  onUpdated: (updated: PublicationRecord) => void
  onDeleted: () => void
}

function SettingsForm({ publication, canEdit, canDelete, onUpdated, onDeleted }: SettingsFormProps) {
  const [name, setName] = useState(publication.name)
  const [slug, setSlug] = useState(publication.slug)
  const [description, setDescription] = useState(publication.description ?? '')
  const [websiteUrl, setWebsiteUrl] = useState(publication.website_url ?? '')
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingCover, setUploadingCover] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string
    slug?: string
    description?: string
    websiteUrl?: string
  }>({})

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit) return
    setError(null)
    setSuccess(null)

    const errors = {
      name: validatePublicationName(name) ?? undefined,
      slug: validatePublicationSlug(slug) ?? undefined,
      description: validatePublicationDescription(description) ?? undefined,
      websiteUrl: validateOptionalUrl(websiteUrl, 'Website URL') ?? undefined,
    }
    setFieldErrors(errors)
    if (Object.values(errors).some(Boolean)) return

    setSaving(true)
    const result = await updatePublication(publication.id, {
      name,
      slug,
      description: description.trim() || null,
      websiteUrl: websiteUrl.trim() || null,
    })
    setSaving(false)

    if (result.error || !result.publication) {
      setError(result.error ?? 'Unable to save publication settings.')
      return
    }

    onUpdated(result.publication)
    setSuccess('Publication settings saved.')
  }

  async function handleUploadImage(kind: 'logo' | 'cover', file: File) {
    if (!canEdit) return
    const setBusy = kind === 'logo' ? setUploadingLogo : setUploadingCover
    const setImgError = kind === 'logo' ? setLogoError : setCoverError
    const field = kind === 'logo' ? 'logo_url' : 'cover_image_url'
    const previousUrl = kind === 'logo' ? publication.logo_url : publication.cover_image_url

    setImgError(null)
    setSuccess(null)
    setBusy(true)

    const upload = await uploadPublicationAsset(publication.id, kind, file)
    if (upload.error || !upload.publicUrl) {
      setBusy(false)
      setImgError(upload.error ?? 'Upload failed.')
      return
    }

    const updated = await updatePublicationImage(publication.id, field, upload.publicUrl)
    setBusy(false)

    if (updated.error || !updated.publication) {
      // Roll back newly uploaded object if DB update fails
      await deletePublicationAssetByUrl(upload.publicUrl)
      setImgError(updated.error ?? 'Failed to save image URL.')
      return
    }

    // Safely delete previous image inside our own publication-assets bucket
    await deletePublicationAssetByUrl(previousUrl)
    onUpdated(updated.publication)
    setSuccess(`Publication ${kind === 'logo' ? 'logo' : 'cover image'} updated.`)
  }

  async function handleRemoveImage(kind: 'logo' | 'cover') {
    if (!canEdit) return
    const setBusy = kind === 'logo' ? setUploadingLogo : setUploadingCover
    const setImgError = kind === 'logo' ? setLogoError : setCoverError
    const field = kind === 'logo' ? 'logo_url' : 'cover_image_url'
    const previousUrl = kind === 'logo' ? publication.logo_url : publication.cover_image_url

    setImgError(null)
    setSuccess(null)
    setBusy(true)

    const updated = await updatePublicationImage(publication.id, field, null)
    setBusy(false)

    if (updated.error || !updated.publication) {
      setImgError(updated.error ?? 'Unable to remove image.')
      return
    }

    await deletePublicationAssetByUrl(previousUrl)
    onUpdated(updated.publication)
    setSuccess(`Publication ${kind === 'logo' ? 'logo' : 'cover image'} removed.`)
  }

  async function handleDelete() {
    setDeleting(true)
    const result = await deletePublication(publication.id)
    if (result.error) {
      setDeleting(false)
      setConfirmDeleteOpen(false)
      setError(result.error)
      return
    }

    // Best-effort cleanup of publication-assets objects after deletion
    await Promise.all([
      deletePublicationAssetByUrl(publication.logo_url),
      deletePublicationAssetByUrl(publication.cover_image_url),
    ])
    onDeleted()
  }

  return (
    <div className="space-y-6">
      {!canEdit && (
        <AuthStatusAlert
          variant="info"
          message="You have read-only access to publication settings. Only owners and admins can edit publication details or upload branding images."
        />
      )}

      {error && <AuthStatusAlert variant="error" message={error} />}
      {success && <AuthStatusAlert variant="success" message={success} />}

      {/* Branding images */}
      <Card>
        <CardHeader>
          <CardTitle>Branding images</CardTitle>
          <CardDescription>
            Stored in Supabase Storage (`publication-assets`). Only owners and admins can upload or replace images.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          <ImageUploadField
            id="settings-logo-upload"
            label="Logo"
            description="Square logo shown on cards, headers, and the public publication page."
            previewUrl={publication.logo_url}
            aspect="square"
            disabled={!canEdit}
            uploading={uploadingLogo}
            error={logoError}
            onFileSelect={(file) => void handleUploadImage('logo', file)}
            onRemove={canEdit ? () => void handleRemoveImage('logo') : undefined}
          />
          <ImageUploadField
            id="settings-cover-upload"
            label="Cover image"
            description="Banner shown across the top of the publication page."
            previewUrl={publication.cover_image_url}
            aspect="banner"
            disabled={!canEdit}
            uploading={uploadingCover}
            error={coverError}
            onFileSelect={(file) => void handleUploadImage('cover', file)}
            onRemove={canEdit ? () => void handleRemoveImage('cover') : undefined}
          />
        </CardContent>
      </Card>

      {/* General details */}
      <form onSubmit={(e) => void handleSave(e)} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>General settings</CardTitle>
            <CardDescription>Update your publication name, slug, description, and website.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="edit-pub-name" className="text-sm font-medium text-foreground">
                  Publication name
                </label>
                <Input
                  id="edit-pub-name"
                  disabled={!canEdit}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {fieldErrors.name && <p className="text-xs text-destructive">{fieldErrors.name}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-pub-slug" className="text-sm font-medium text-foreground">
                  URL slug
                </label>
                <Input
                  id="edit-pub-slug"
                  disabled={!canEdit}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                />
                {fieldErrors.slug && <p className="text-xs text-destructive">{fieldErrors.slug}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-pub-description" className="text-sm font-medium text-foreground">
                Description
              </label>
              <Textarea
                id="edit-pub-description"
                disabled={!canEdit}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              {fieldErrors.description && (
                <p className="text-xs text-destructive">{fieldErrors.description}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-pub-website" className="text-sm font-medium text-foreground">
                Website URL
              </label>
              <Input
                id="edit-pub-website"
                type="url"
                disabled={!canEdit}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
              />
              {fieldErrors.websiteUrl && (
                <p className="text-xs text-destructive">{fieldErrors.websiteUrl}</p>
              )}
            </div>

            {canEdit && (
              <div className="flex justify-end border-t border-border pt-4">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Save changes
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {/* Danger zone */}
      {canDelete && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>
              Deleting this publication removes its memberships and categories permanently. Published articles are retained as independent articles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive" onClick={() => setConfirmDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete publication
            </Button>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${publication.name}"?`}
        description="This action cannot be undone. Publication memberships and categories will be removed, and linked articles will become independent articles."
        confirmLabel="Delete publication"
        destructive
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  )
}

export function DashboardPublicationSettingsPage() {
  const params = useParams<{ publicationId: string }>()
  const publicationId = params?.publicationId ?? ''
  const router = useRouter()
  const { user } = useAuth()
  const [state, setState] = useState<{
    key: string | null
    item: PublicationWithRole | null
    notFound: boolean
    error: string | null
  }>({ key: null, item: null, notFound: false, error: null })

  const currentKey = user ? `${user.id}:${publicationId}` : null

  useEffect(() => {
    if (!user || !publicationId) return
    let active = true

    async function load() {
      const res = await getPublicationForMember(publicationId, user!.id)
      if (!active) return
      setState({
        key: `${user!.id}:${publicationId}`,
        item: res.item,
        notFound: Boolean(res.notFound),
        error: res.error ?? null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [publicationId, user])

  if (currentKey && state.key !== currentKey) {
    return (
      <Card className="p-10">
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading publication settings...
        </div>
      </Card>
    )
  }

  if (state.notFound || !state.item) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Publication not found"
        description={state.error ?? 'You do not have access to this publication.'}
        action={
          <Link href={ROUTES.dashboardPublications} className={buttonVariants({ variant: 'outline' })}>
            Back to publications
          </Link>
        }
      />
    )
  }

  const { publication, role } = state.item

  return (
    <div className="space-y-6">
      <PublicationNavHeader publication={publication} role={role} />
      <SettingsForm
        key={`${publication.id}:${publication.updated_at}`}
        publication={publication}
        canEdit={canEditPublication(role)}
        canDelete={canDeletePublication(role)}
        onUpdated={(updated) =>
          setState((prev) =>
            prev.item ? { ...prev, item: { ...prev.item, publication: updated } } : prev,
          )
        }
        onDeleted={() => router.replace(ROUTES.dashboardPublications)}
      />
    </div>
  )
}
