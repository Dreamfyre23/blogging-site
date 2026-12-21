'use client'

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link2, Loader2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, type TabItem } from '@/components/ui/tabs'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { validateOptionalUrl } from '@/features/auth/utils/validation'
import { uploadArticleImage, validateImageFile } from '@/lib/storage'

type InsertTab = 'upload' | 'url'

interface ImageInsertDialogProps {
  open: boolean
  userId: string
  onInsert: (attrs: { src: string; alt: string; caption: string }) => void
  onClose: () => void
}

const tabs: TabItem<InsertTab>[] = [
  { value: 'upload', label: 'Upload image' },
  { value: 'url', label: 'From URL' },
]

export function ImageInsertDialog({ open, userId, onInsert, onClose }: ImageInsertDialogProps) {
  const [tab, setTab] = useState<InsertTab>('upload')
  const [url, setUrl] = useState('')
  const [alt, setAlt] = useState('')
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  function resetAndClose() {
    setUrl('')
    setAlt('')
    setCaption('')
    setError(null)
    setUploading(false)
    onClose()
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const fileError = validateImageFile(file)
    if (fileError) {
      setError(fileError)
      return
    }

    setError(null)
    setUploading(true)
    const result = await uploadArticleImage(userId, 'inline', file)
    setUploading(false)

    if (result.error || !result.publicUrl) {
      setError(result.error ?? 'Unable to upload image.')
      return
    }

    onInsert({
      src: result.publicUrl,
      alt: alt.trim(),
      caption: caption.trim(),
    })
    resetAndClose()
  }

  function handleUrlSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const trimmed = url.trim()
    if (!trimmed) {
      setError('Enter an image URL.')
      return
    }
    const urlError = validateOptionalUrl(trimmed, 'Image URL')
    if (urlError) {
      setError(urlError)
      return
    }
    onInsert({ src: trimmed, alt: alt.trim(), caption: caption.trim() })
    resetAndClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!uploading) resetAndClose()
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="image-dialog-title" className="text-lg font-semibold text-foreground">
            Insert image
          </h2>
          <button
            type="button"
            disabled={uploading}
            onClick={resetAndClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Tabs items={tabs} value={tab} onChange={setTab} />

        {error && <AuthStatusAlert variant="error" message={error} />}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="img-alt" className="text-xs font-medium text-foreground">
              Alt text <span className="font-normal text-muted-foreground">(recommended)</span>
            </label>
            <Input
              id="img-alt"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="Describe the image for screen readers"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="img-caption" className="text-xs font-medium text-foreground">
              Caption <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="img-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Optional caption below the image"
            />
          </div>
        </div>

        {tab === 'upload' ? (
          <div className="space-y-3 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={uploading}
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center transition-colors hover:border-primary/40 hover:bg-muted/50 cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <span className="text-sm font-medium text-foreground">Uploading image...</span>
                </>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-muted-foreground" />
                  <span className="text-sm font-medium text-foreground">
                    Click to choose an image
                  </span>
                  <span className="text-xs text-muted-foreground">
                    PNG, JPEG, WebP, or GIF · max 10 MB
                  </span>
                </>
              )}
            </button>
          </div>
        ) : (
          <form onSubmit={handleUrlSubmit} noValidate className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <label htmlFor="img-url" className="text-xs font-medium text-foreground">
                Image URL
              </label>
              <Input
                id="img-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/photo.png"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={resetAndClose}>
                Cancel
              </Button>
              <Button type="submit">
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Insert image
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
