'use client'

import { useState, type FormEvent } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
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
import { updateProfile } from '@/features/users/services/profileService'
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
  avatarUrl?: string
  websiteUrl?: string
}

export function ProfileForm({ profile, onSaved }: ProfileFormProps) {
  const [displayName, setDisplayName] = useState(profile.display_name)
  const [username, setUsername] = useState(profile.username)
  const [bio, setBio] = useState(profile.bio ?? '')
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? '')
  const [websiteUrl, setWebsiteUrl] = useState(profile.website_url ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSaved(false)

    const errors: FieldErrors = {
      displayName: validateDisplayName(displayName) ?? undefined,
      username: validateUsername(username) ?? undefined,
      bio: validateBio(bio) ?? undefined,
      avatarUrl: validateOptionalUrl(avatarUrl, 'Avatar URL') ?? undefined,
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

  const trimmedAvatarPreview = avatarUrl.trim()
  const previewSrc =
    trimmedAvatarPreview && !validateOptionalUrl(trimmedAvatarPreview, 'Avatar URL')
      ? trimmedAvatarPreview
      : undefined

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
          {saved && (
            <AuthStatusAlert variant="success" message="Your profile has been updated." />
          )}

          {/* Avatar preview & URL field (prepared for future Supabase Storage upload) */}
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-muted/25 p-4 sm:flex-row sm:items-center">
            <Avatar name={displayName || profile.display_name} src={previewSrc} size="xl" />
            <div className="flex-1 space-y-2">
              <label htmlFor="settings-avatar-url" className="text-sm font-medium text-foreground">
                Avatar URL
              </label>
              <Input
                id="settings-avatar-url"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
                aria-invalid={Boolean(fieldErrors.avatarUrl)}
              />
              {fieldErrors.avatarUrl ? (
                <p className="text-xs text-destructive">{fieldErrors.avatarUrl}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Paste an image URL for now. Direct uploads via Supabase Storage will be added later.
                </p>
              )}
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
