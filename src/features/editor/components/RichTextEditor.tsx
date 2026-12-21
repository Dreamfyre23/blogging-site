'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import { createEditorExtensions } from '@/features/editor/extensions/createExtensions'
import { EditorToolbar } from '@/features/editor/components/EditorToolbar'
import { EditorBubbleMenu } from '@/features/editor/components/EditorBubbleMenu'
import { SlashCommandMenu } from '@/features/editor/components/SlashCommandMenu'
import { ImageInsertDialog } from '@/features/editor/components/ImageInsertDialog'
import { LinkInsertDialog } from '@/features/editor/components/LinkInsertDialog'
import { EditorStatusBar } from '@/features/editor/components/EditorStatusBar'
import { calculateReadingTimeMinutes, countWordsFromText } from '@/features/editor/utils/slug'
import type { EditorStats } from '@/features/editor/types'

interface RichTextEditorProps {
  initialContent: JSONContent
  userId: string
  headerSlot?: React.ReactNode
  onChange: (content: JSONContent, stats: EditorStats) => void
  onStatsReady?: (stats: EditorStats) => void
}

function readStats(text: string, characterCount: number): EditorStats {
  const words = countWordsFromText(text)
  return {
    words,
    characters: characterCount,
    readingTimeMinutes: calculateReadingTimeMinutes(words),
  }
}

export function RichTextEditor({
  initialContent,
  userId,
  headerSlot,
  onChange,
  onStatsReady,
}: RichTextEditorProps) {
  const extensions = useMemo(() => createEditorExtensions(true), [])
  const [imageDialogOpen, setImageDialogOpen] = useState(false)
  const [linkDialogState, setLinkDialogState] = useState<{ open: boolean; initialUrl: string }>({
    open: false,
    initialUrl: '',
  })
  const [stats, setStats] = useState<EditorStats>({
    words: 0,
    characters: 0,
    readingTimeMinutes: 1,
  })

  const editor = useEditor({
    extensions,
    content: initialContent,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    onCreate: ({ editor: created }) => {
      const charCount = created.storage.characterCount.characters()
      const nextStats = readStats(created.getText(), charCount)
      setStats(nextStats)
      onStatsReady?.(nextStats)
    },
    onUpdate: ({ editor: updated }) => {
      const charCount = updated.storage.characterCount.characters()
      const nextStats = readStats(updated.getText(), charCount)
      setStats(nextStats)
      onChange(updated.getJSON(), nextStats)
    },
    editorProps: {
      attributes: {
        class: 'tiptap focus:outline-none',
        spellcheck: 'true',
      },
    },
  })

  const openLinkDialog = useCallback(() => {
    if (!editor) return
    const currentHref = (editor.getAttributes('link').href as string) ?? ''
    setLinkDialogState({ open: true, initialUrl: currentHref })
  }, [editor])

  const openImageDialog = useCallback(() => {
    setImageDialogOpen(true)
  }, [])

  // Keyboard shortcut Ctrl/Cmd+K to insert/edit link
  useEffect(() => {
    if (!editor) return
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (editor!.isFocused) {
          event.preventDefault()
          openLinkDialog()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [editor, openLinkDialog])

  if (!editor) {
    return null
  }

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <EditorToolbar
        editor={editor}
        onInsertImage={openImageDialog}
        onEditLink={openLinkDialog}
      />

      <div className="mx-auto w-full max-w-[740px] flex-1 px-4 py-8 sm:px-6">
        {headerSlot}
        <EditorContent editor={editor} />
      </div>

      <EditorStatusBar stats={stats} />

      <EditorBubbleMenu editor={editor} onEditLink={openLinkDialog} />
      <SlashCommandMenu editor={editor} onInsertImage={openImageDialog} />

      <ImageInsertDialog
        open={imageDialogOpen}
        userId={userId}
        onInsert={({ src, alt, caption }) => {
          editor
            .chain()
            .focus()
            .insertContent({
              type: 'image',
              attrs: { src, alt, caption, align: 'center', width: 100 },
            })
            .run()
        }}
        onClose={() => setImageDialogOpen(false)}
      />

      <LinkInsertDialog
        key={`${linkDialogState.open}:${linkDialogState.initialUrl}`}
        open={linkDialogState.open}
        initialUrl={linkDialogState.initialUrl}
        onSubmit={(url) => {
          editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
        }}
        onRemove={() => {
          editor.chain().focus().extendMarkRange('link').unsetLink().run()
        }}
        onClose={() => setLinkDialogState({ open: false, initialUrl: '' })}
      />
    </div>
  )
}
