'use client'

import { useState, type FormEvent } from 'react'
import { Link2, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { validateOptionalUrl } from '@/features/auth/utils/validation'

interface LinkInsertDialogProps {
  open: boolean
  initialUrl: string
  onSubmit: (url: string) => void
  onRemove: () => void
  onClose: () => void
}

export function LinkInsertDialog({
  open,
  initialUrl,
  onSubmit,
  onRemove,
  onClose,
}: LinkInsertDialogProps) {
  const [url, setUrl] = useState(initialUrl)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const trimmed = url.trim()
    if (!trimmed) {
      onRemove()
      onClose()
      return
    }
    const err = validateOptionalUrl(trimmed, 'Link URL')
    if (err) {
      setError(err)
      return
    }
    onSubmit(trimmed)
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="link-dialog-title" className="text-base font-semibold text-foreground">
            {initialUrl ? 'Edit link' : 'Insert link'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && <AuthStatusAlert variant="error" message={error} />}

        <form onSubmit={handleSave} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="editor-link-url" className="text-xs font-medium text-foreground">
              URL
            </label>
            <Input
              id="editor-link-url"
              type="url"
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            {initialUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onRemove()
                  onClose()
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Apply
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
