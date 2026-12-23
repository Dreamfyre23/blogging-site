'use client'

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ExternalLink, Loader2, Trash2, Upload } from 'lucide-react'
import Link from 'next/link'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import {
  normalizeUsername,
  validateBio,
  validateDisplayName,
  validateOptionalUrl,
  validateUsername,
} from '@/features/auth/utils/validation'
import { updateProfile, updateProfileAvatar } from '@/features/users/services/profileService'
import { deleteUserAvatarByUrl, uploadUserAvatar } from '@/lib/storage'
import { authorPath } from '@/lib/routes'
import { formatDate } from '@/utils/format'
import type { Profile } from '@/features/auth/types'

interface ProfileFormProps {
  profile: Profile
  onSaved: () => Promise<void>
}

interface FieldErrors {
  displayName?: string
  username?: string
  bio?: string
  websiteUrl?: string
}

export function ProfileForm({ profile, onSaved }: ProfileFormProps) {
  const avatarInputRef = useRef<HTMLInputElement | null>(null)
  const [displayName, setDisplayName] = useState(profile.display_name)
  const [username, setUsername] = useState(profile.username)
  const [bio, setBio] = useState(profile.bio ?? '')
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? '')
  const [websiteUrl, setWebsiteUrl] = useState(profile.website_url ?? '')
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || uploadingAvatar) return

    setError(null)
    setSaved(false)
    setAvatarMessage(null)
    setUploadingAvatar(true)

    const previousUrl = avatarUrl.trim() || null
    const uploaded = await uploadUserAvatar(profile.id, file)
    if (uploaded.error || !uploaded.publicUrl) {
      setUploadingAvatar(false)
      setError(uploaded.error ?? 'Unable to upload profile picture.')
      return
    }

    const updated = await updateProfileAvatar(profile.id, uploaded.publicUrl)
    setUploadingAvatar(false)

    if (updated.error) {
      await deleteUserAvatarByUrl(uploaded.publicUrl)
      setError(updated.error)
      return
    }

    setAvatarUrl(uploaded.publicUrl)
    if (previousUrl && previousUrl !== uploaded.publicUrl) {
      await deleteUserAvatarByUrl(previousUrl)
    }
    await onSaved()
    setAvatarMessage('Profile picture updated.')
  }

  async function handleRemoveAvatar() {
    if (!avatarUrl || uploadingAvatar) return
    setError(null)
    setSaved(false)
    setAvatarMessage(null)
    setUploadingAvatar(true)

    const previousUrl = avatarUrl.trim()
    const updated = await updateProfileAvatar(profile.id, null)
    setUploadingAvatar(false)

    if (updated.error) {
      setError(updated.error)
      return
    }

    setAvatarUrl('')
    if (previousUrl) {
      await deleteUserAvatarByUrl(previousUrl)
    }
    await onSaved()
    setAvatarMessage('Profile picture removed.')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSaved(false)
    setAvatarMessage(null)

    const errors: FieldErrors = {
      displayName: validateDisplayName(displayName) ?? undefined,
      username: validateUsername(username) ?? undefined,
      bio: validateBio(bio) ?? undefined,
      websiteUrl: validateOptionalUrl(websiteUrl, 'Website URL') ?? undefined,
    }
    setFieldErrors(errors)

    if (Object.values(errors).some(Boolean)) return

    setSaving(true)
    const result = await updateProfile(profile.id, {
      display_name: displayName,
      username: normalizeUsername(username),
      bio: bio.trim() || null,
      avatar_url: avatarUrl.trim() || null,
      website_url: websiteUrl.trim() || null,
    })
    setSaving(false)

    if (result.error) {
      setError(result.error)
      return
    }

    await onSaved()
    setSaved(true)
  }

  const previewSrc = avatarUrl.trim() || undefined

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle>Public profile</CardTitle>
            <CardDescription>
              Visible on your public author profile page and published articles.
            </CardDescription>
          </div>
          <Link
            href={authorPath(profile.username)}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            View public profile
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>

        <CardContent className="space-y-5">
          {error && <AuthStatusAlert variant="error" message={error} />}
          {(saved || avatarMessage) && (
            <AuthStatusAlert
              variant="success"
              message={avatarMessage ?? 'Your profile has been updated.'}
            />
          )}

          {/* Profile picture upload (Supabase Storage avatars bucket) */}
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-muted/25 p-4 sm:flex-row sm:items-center">
            <div className="relative inline-flex shrink-0 self-start sm:self-center">
              <Avatar name={displayName || profile.display_name} src={previewSrc} size="xl" />
              {uploadingAvatar && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/75">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="settings-avatar-file" className="text-sm font-medium text-foreground">
                  Profile picture
                </label>
                <span className="text-[11px] text-muted-foreground">
                  PNG, JPEG, WebP, GIF · max 5 MB
                </span>
              </div>
              <input
                ref={avatarInputRef}
                id="settings-avatar-file"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={uploadingAvatar || saving}
                onChange={(e) => void handleAvatarChange(e)}
                className="sr-only"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingAvatar || saving}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {previewSrc ? 'Change photo' : 'Upload photo'}
                </Button>
                {previewSrc && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={uploadingAvatar || saving}
                    onClick={() => void handleRemoveAvatar()}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Upload a photo directly from your device. It is stored securely and displayed on your author profile and articles.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="settings-name" className="text-sm font-medium text-foreground">
                Display name
              </label>
              <Input
                id="settings-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.displayName)}
              />
              {fieldErrors.displayName && (
                <p className="text-xs text-destructive">{fieldErrors.displayName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-username" className="text-sm font-medium text-foreground">
                Username
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  @
                </span>
                <Input
                  id="settings-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="pl-7"
                  aria-invalid={Boolean(fieldErrors.username)}
                />
              </div>
              {fieldErrors.username && (
                <p className="text-xs text-destructive">{fieldErrors.username}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="settings-bio" className="text-sm font-medium text-foreground">
                Bio
              </label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {bio.length}/500
              </span>
            </div>
            <Textarea
              id="settings-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell readers a bit about yourself..."
              aria-invalid={Boolean(fieldErrors.bio)}
            />
            {fieldErrors.bio && (
              <p className="text-xs text-destructive">{fieldErrors.bio}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-website" className="text-sm font-medium text-foreground">
              Website URL
            </label>
            <Input
              id="settings-website"
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://yourwebsite.com"
              aria-invalid={Boolean(fieldErrors.websiteUrl)}
            />
            {fieldErrors.websiteUrl && (
              <p className="text-xs text-destructive">{fieldErrors.websiteUrl}</p>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              Member since {formatDate(profile.created_at)}
            </p>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Save changes
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  )
}
