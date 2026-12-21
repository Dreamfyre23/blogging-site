'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { validateOptionalUrl } from '@/features/auth/utils/validation'
import { ImageUploadField } from '@/features/publications/components/ImageUploadField'
import {
  createPublication,
  updatePublicationImage,
} from '@/features/publications/services/publicationService'
import {
  slugifyPublicationName,
  validatePublicationDescription,
  validatePublicationName,
  validatePublicationSlug,
} from '@/features/publications/utils/validation'
import { uploadPublicationAsset, validateImageFile } from '@/lib/storage'
import { ROUTES } from '@/lib/routes'

interface FieldErrors {
  name?: string
  slug?: string
  description?: string
  websiteUrl?: string
  logo?: string
  cover?: string
}

export function DashboardPublicationNewPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [description, setDescription] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview)
    }
  }, [logoPreview])

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview)
    }
  }, [coverPreview])

  function handleNameChange(value: string) {
    setName(value)
    if (!slugTouched) {
      setSlug(slugifyPublicationName(value))
    }
  }

  function handleSelectLogo(file: File) {
    const fileError = validateImageFile(file)
    setFieldErrors((prev) => ({ ...prev, logo: fileError ?? undefined }))
    if (fileError) return
    if (logoPreview) URL.revokeObjectURL(logoPreview)
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  function handleSelectCover(file: File) {
    const fileError = validateImageFile(file)
    setFieldErrors((prev) => ({ ...prev, cover: fileError ?? undefined }))
    if (fileError) return
    if (coverPreview) URL.revokeObjectURL(coverPreview)
    setCoverFile(file)
    setCoverPreview(URL.createObjectURL(file))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const errors: FieldErrors = {
      name: validatePublicationName(name) ?? undefined,
      slug: validatePublicationSlug(slug) ?? undefined,
      description: validatePublicationDescription(description) ?? undefined,
      websiteUrl: validateOptionalUrl(websiteUrl, 'Website URL') ?? undefined,
    }
    setFieldErrors(errors)
    if (Object.values(errors).some(Boolean)) return

    setSubmitting(true)
    const created = await createPublication({
      name,
      slug,
      description: description.trim() || null,
      websiteUrl: websiteUrl.trim() || null,
    })

    if (created.error || !created.publication) {
      setSubmitting(false)
      setError(created.error ?? 'Unable to create publication.')
      return
    }

    const publicationId = created.publication.id
    const warnings: string[] = []

    if (logoFile) {
      const upload = await uploadPublicationAsset(publicationId, 'logo', logoFile)
      if (upload.publicUrl) {
        await updatePublicationImage(publicationId, 'logo_url', upload.publicUrl)
      } else {
        warnings.push('Logo upload failed and can be retried in Settings.')
      }
    }

    if (coverFile) {
      const upload = await uploadPublicationAsset(publicationId, 'cover', coverFile)
      if (upload.publicUrl) {
        await updatePublicationImage(publicationId, 'cover_image_url', upload.publicUrl)
      } else {
        warnings.push('Cover image upload failed and can be retried in Settings.')
      }
    }

    setSubmitting(false)
    const notice =
      warnings.length > 0 ? warnings.join(' ') : 'Publication created successfully.'
    router.replace(
      `${ROUTES.dashboardPublications}/${publicationId}?notice=${encodeURIComponent(notice)}`,
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href={ROUTES.dashboardPublications}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to publications
      </Link>

      <PageHeader
        title="Create publication"
        description="Launch a publication to publish articles under a shared brand and collaborate with other authors."
      />

      <form onSubmit={(e) => void handleSubmit(e)} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>Publication details</CardTitle>
            <CardDescription>
              You will automatically be assigned as the publication owner.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {error && <AuthStatusAlert variant="error" message={error} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="pub-name" className="text-sm font-medium text-foreground">
                  Publication name
                </label>
                <Input
                  id="pub-name"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Engineering Journal"
                  aria-invalid={Boolean(fieldErrors.name)}
                />
                {fieldErrors.name && <p className="text-xs text-destructive">{fieldErrors.name}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pub-slug" className="text-sm font-medium text-foreground">
                  URL slug
                </label>
                <div className="flex items-center rounded-lg border border-input bg-muted/40 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
                  <span className="pl-3 text-xs text-muted-foreground select-none">/p/</span>
                  <Input
                    id="pub-slug"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true)
                      setSlug(e.target.value.toLowerCase())
                    }}
                    placeholder="engineering-journal"
                    className="border-0 bg-transparent pl-1 focus-visible:ring-0"
                    aria-invalid={Boolean(fieldErrors.slug)}
                  />
                </div>
                {fieldErrors.slug ? (
                  <p className="text-xs text-destructive">{fieldErrors.slug}</p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Auto-suggested from name. You can customize it manually.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="pub-description" className="text-sm font-medium text-foreground">
                  Description
                </label>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {description.length}/600
                </span>
              </div>
              <Textarea
                id="pub-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this publication cover?"
                aria-invalid={Boolean(fieldErrors.description)}
              />
              {fieldErrors.description && (
                <p className="text-xs text-destructive">{fieldErrors.description}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pub-website" className="text-sm font-medium text-foreground">
                Website URL <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                id="pub-website"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                aria-invalid={Boolean(fieldErrors.websiteUrl)}
              />
              {fieldErrors.websiteUrl && (
                <p className="text-xs text-destructive">{fieldErrors.websiteUrl}</p>
              )}
            </div>

            <div className="grid gap-6 border-t border-border pt-5 sm:grid-cols-2">
              <ImageUploadField
                id="pub-logo-upload"
                label="Logo (optional)"
                description="Square image displayed on publication cards and headers."
                previewUrl={logoPreview}
                aspect="square"
                disabled={submitting}
                error={fieldErrors.logo}
                onFileSelect={handleSelectLogo}
                onRemove={() => {
                  if (logoPreview) URL.revokeObjectURL(logoPreview)
                  setLogoFile(null)
                  setLogoPreview(null)
                }}
              />

              <ImageUploadField
                id="pub-cover-upload"
                label="Cover image (optional)"
                description="Wide banner shown on your public publication page."
                previewUrl={coverPreview}
                aspect="banner"
                disabled={submitting}
                error={fieldErrors.cover}
                onFileSelect={handleSelectCover}
                onRemove={() => {
                  if (coverPreview) URL.revokeObjectURL(coverPreview)
                  setCoverFile(null)
                  setCoverPreview(null)
                }}
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-border pt-5">
              <Link
                href={ROUTES.dashboardPublications}
                className={buttonVariants({ variant: 'outline' })}
              >
                Cancel
              </Link>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Create publication
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}
