'use client'

import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/core'
import {
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table2,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SlashCommandItem {
  id: string
  title: string
  description: string
  icon: LucideIcon
  keywords: string[]
  action: (editor: Editor, openImageDialog: () => void) => void
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'paragraph',
    title: 'Text',
    description: 'Start writing plain body text',
    icon: Type,
    keywords: ['text', 'paragraph', 'p'],
    action: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    id: 'h1',
    title: 'Heading 1',
    description: 'Large section heading',
    icon: Heading1,
    keywords: ['h1', 'heading', 'title'],
    action: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    title: 'Heading 2',
    description: 'Medium section heading',
    icon: Heading2,
    keywords: ['h2', 'heading', 'subtitle'],
    action: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'h3',
    title: 'Heading 3',
    description: 'Small section heading',
    icon: Heading3,
    keywords: ['h3', 'heading'],
    action: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bullet',
    title: 'Bullet list',
    description: 'Unordered list of items',
    icon: List,
    keywords: ['bullet', 'list', 'ul'],
    action: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'ordered',
    title: 'Numbered list',
    description: 'Ordered sequential list',
    icon: ListOrdered,
    keywords: ['ordered', 'number', 'list', 'ol'],
    action: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'quote',
    title: 'Blockquote',
    description: 'Highlight a quote or callout',
    icon: Quote,
    keywords: ['quote', 'blockquote', 'callout'],
    action: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    id: 'code',
    title: 'Code block',
    description: 'Syntax-highlighted code snippet',
    icon: FileCode2,
    keywords: ['code', 'snippet', 'pre'],
    action: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: 'image',
    title: 'Image',
    description: 'Upload or embed an image URL',
    icon: ImagePlus,
    keywords: ['image', 'img', 'photo', 'picture', 'upload'],
    action: (_editor, openImageDialog) => openImageDialog(),
  },
  {
    id: 'table',
    title: 'Table',
    description: 'Insert a 3×3 data table',
    icon: Table2,
    keywords: ['table', 'grid'],
    action: (editor) =>
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: 'divider',
    title: 'Divider',
    description: 'Visually separate sections',
    icon: Minus,
    keywords: ['divider', 'hr', 'line', 'separator'],
    action: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
]

interface SlashCommandMenuProps {
  editor: Editor
  onInsertImage: () => void
}

interface SlashMenuState {
  open: boolean
  query: string
  from: number
  to: number
  coords: { top: number; left: number }
}

export function SlashCommandMenu({ editor, onInsertImage }: SlashCommandMenuProps) {
  const [menu, setMenu] = useState<SlashMenuState>({
    open: false,
    query: '',
    from: 0,
    to: 0,
    coords: { top: 0, left: 0 },
  })
  const [activeIndex, setActiveIndex] = useState(0)

  const filtered = menu.query
    ? SLASH_COMMANDS.filter((item) => {
        const q = menu.query.toLowerCase()
        return (
          item.title.toLowerCase().includes(q) ||
          item.keywords.some((kw) => kw.includes(q))
        )
      })
    : SLASH_COMMANDS

  useEffect(() => {
    function detectSlash() {
      if (!editor.isEditable || editor.isActive('codeBlock')) {
        setMenu((prev) => (prev.open ? { ...prev, open: false } : prev))
        return
      }

      const { selection } = editor.state
      if (!selection.empty) {
        setMenu((prev) => (prev.open ? { ...prev, open: false } : prev))
        return
      }

      const $from = selection.$from
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\ufffc', '\ufffc')
      const match = /(?:^|\s)\/([a-z0-9]*)$/i.exec(textBefore)

      if (!match) {
        setMenu((prev) => (prev.open ? { ...prev, open: false } : prev))
        return
      }

      const query = match[1] ?? ''
      const from = selection.from - query.length - 1
      const to = selection.from
      const coords = editor.view.coordsAtPos(selection.from)

      setMenu({
        open: true,
        query,
        from,
        to,
        coords: {
          top: coords.bottom + 8,
          left: Math.min(coords.left, Math.max(16, window.innerWidth - 280)),
        },
      })
      setActiveIndex(0)
    }

    editor.on('selectionUpdate', detectSlash)
    editor.on('update', detectSlash)
    return () => {
      editor.off('selectionUpdate', detectSlash)
      editor.off('update', detectSlash)
    }
  }, [editor])

  function runCommand(item: SlashCommandItem) {
    editor.chain().focus().deleteRange({ from: menu.from, to: menu.to }).run()
    setMenu((prev) => ({ ...prev, open: false }))
    item.action(editor, onInsertImage)
  }

  useEffect(() => {
    if (!menu.open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenu((prev) => ({ ...prev, open: false }))
        return
      }
      if (filtered.length === 0) return

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActiveIndex((prev) => (prev + 1) % filtered.length)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length)
      } else if (event.key === 'Enter') {
        const selected = filtered[activeIndex]
        if (selected) {
          event.preventDefault()
          editor.chain().focus().deleteRange({ from: menu.from, to: menu.to }).run()
          setMenu((prev) => ({ ...prev, open: false }))
          selected.action(editor, onInsertImage)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [activeIndex, editor, filtered, menu.from, menu.open, menu.to, onInsertImage])

  if (!menu.open || filtered.length === 0) return null

  return (
    <div
      role="listbox"
      aria-label="Insert block"
      style={{ top: menu.coords.top, left: menu.coords.left }}
      className="fixed z-50 w-64 overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-xl"
    >
      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Insert block
      </p>
      <div className="max-h-72 overflow-y-auto">
        {filtered.map((item, index) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => runCommand(item)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                index === activeIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-foreground">
                  {item.title}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
