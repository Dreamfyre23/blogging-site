'use client'

import { useRef, type ChangeEvent } from 'react'
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ImageUploadFieldProps {
  id: string
  label: string
  description: string
  previewUrl: string | null
  aspect: 'square' | 'banner'
  disabled?: boolean
  uploading?: boolean
  error?: string | null
  onFileSelect: (file: File) => void
  onRemove?: () => void
}

export function ImageUploadField({
  id,
  label,
  description,
  previewUrl,
  aspect,
  disabled = false,
  uploading = false,
  error,
  onFileSelect,
  onRemove,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onFileSelect(file)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <span className="text-[11px] text-muted-foreground">PNG, JPEG, WebP, GIF · max 10 MB</span>
      </div>

      <div
        className={cn(
          'relative flex overflow-hidden rounded-xl border border-dashed border-border bg-muted/30',
          aspect === 'square' ? 'h-28 w-28 items-center justify-center' : 'h-36 w-full items-center justify-center',
        )}
      >
        {previewUrl ? (
          <img src={previewUrl} alt={label} className="h-full w-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
            <ImagePlus className="h-6 w-6 opacity-60" aria-hidden="true" />
            <span className="text-xs">{aspect === 'square' ? 'No logo' : 'No cover image'}</span>
          </div>
        )}
        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/75">
            <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        disabled={disabled || uploading}
        onChange={handleChange}
        className="sr-only"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {previewUrl ? 'Replace image' : 'Choose image'}
        </Button>
        {previewUrl && onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || uploading}
            onClick={onRemove}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">{description}</p>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
