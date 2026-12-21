'use client'

import { useEffect, useMemo } from 'react'
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import { BookOpen, Clock } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { createEditorExtensions } from '@/features/editor/extensions/createExtensions'
import { formatReadingTime } from '@/utils/format'

interface ArticlePreviewProps {
  title: string
  excerpt: string
  coverImageUrl: string | null
  content: JSONContent
  tags: string[]
  readingTimeMinutes: number
  authorName: string
  authorUsername: string
  authorAvatarUrl: string | null
  publicationName: string | null
}

export function ArticlePreview({
  title,
  excerpt,
  coverImageUrl,
  content,
  tags,
  readingTimeMinutes,
  authorName,
  authorUsername,
  authorAvatarUrl,
  publicationName,
}: ArticlePreviewProps) {
  const extensions = useMemo(() => createEditorExtensions(false), [])

  const previewEditor = useEditor({
    extensions,
    content,
    editable: false,
    editorProps: {
      attributes: {
        class: 'tiptap tiptap-preview',
      },
    },
  })

  useEffect(() => {
    if (previewEditor && !previewEditor.isDestroyed) {
      previewEditor.commands.setContent(content)
    }
  }, [content, previewEditor])

  return (
    <article className="mx-auto max-w-[740px] px-4 py-10 sm:px-6">
      <div className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
        Draft preview
      </div>

      {coverImageUrl && (
        <div className="mb-8 aspect-[16/9] overflow-hidden rounded-2xl border border-border bg-muted">
          <img src={coverImageUrl} alt={title || 'Cover preview'} className="h-full w-full object-cover" />
        </div>
      )}

      <header className="space-y-4">
        {publicationName && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            In {publicationName}
          </p>
        )}

        <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
          {title.trim() || 'Untitled draft'}
        </h1>

        {excerpt.trim() && (
          <p className="text-lg leading-relaxed text-muted-foreground sm:text-xl">{excerpt}</p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Avatar name={authorName} src={authorAvatarUrl ?? undefined} size="md" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              {authorName}{' '}
              <span className="text-xs font-normal text-muted-foreground">@{authorUsername}</span>
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatReadingTime(readingTimeMinutes)}
            </p>
          </div>
        </div>
      </header>

      <div className="mt-10 border-t border-border pt-8">
        <EditorContent editor={previewEditor} />
      </div>

      {tags.length > 0 && (
        <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
          {tags.map((tag) => (
            <Badge key={tag} variant="outline" className="px-3 py-1 text-xs">
              #{tag}
            </Badge>
          ))}
        </div>
      )}
    </article>
  )
}
