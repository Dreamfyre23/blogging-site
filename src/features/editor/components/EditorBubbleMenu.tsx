'use client'

import type { Editor } from '@tiptap/core'
import { PluginKey } from '@tiptap/pm/state'
import { BubbleMenu } from '@tiptap/react/menus'
import { Bold, Code, Highlighter, Italic, Link2, Strikethrough, Underline } from 'lucide-react'
import { cn } from '@/lib/utils'

const BUBBLE_MENU_PLUGIN_KEY = new PluginKey('editorBubbleMenu')

// Kept at module scope so Tiptap v3's BubbleMenu useEffect does not re-dispatch
// updateOptions transactions on every render when shouldRerenderOnTransaction is true.
function shouldShowBubbleMenu({
  editor: currentEditor,
  state,
}: {
  editor: Editor
  state: Editor['state']
}): boolean {
  if (!currentEditor.isEditable) return false
  if (state.selection.empty) return false
  if (currentEditor.isActive('image') || currentEditor.isActive('codeBlock')) return false
  return true
}

interface EditorBubbleMenuProps {
  editor: Editor
  onEditLink: () => void
}

export function EditorBubbleMenu({ editor, onEditLink }: EditorBubbleMenuProps) {
  const btn = (active: boolean) =>
    cn(
      'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer',
      active
        ? 'bg-primary text-primary-foreground'
        : 'text-foreground hover:bg-muted',
    )

  return (
    <BubbleMenu
      pluginKey={BUBBLE_MENU_PLUGIN_KEY}
      editor={editor}
      shouldShow={shouldShowBubbleMenu}
      className="flex items-center gap-0.5 rounded-lg border border-border bg-card p-1 shadow-lg"
    >
      <button
        type="button"
        title="Bold"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={btn(editor.isActive('bold'))}
      >
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Italic"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={btn(editor.isActive('italic'))}
      >
        <Italic className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Underline"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        className={btn(editor.isActive('underline'))}
      >
        <Underline className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Strikethrough"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleStrike().run()}
        className={btn(editor.isActive('strike'))}
      >
        <Strikethrough className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inline code"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleCode().run()}
        className={btn(editor.isActive('code'))}
      >
        <Code className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Highlight"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().toggleHighlight().run()}
        className={btn(editor.isActive('highlight'))}
      >
        <Highlighter className="h-3.5 w-3.5" />
      </button>
      <span className="mx-0.5 h-4 w-px bg-border" />
      <button
        type="button"
        title="Link"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onEditLink}
        className={btn(editor.isActive('link'))}
      >
        <Link2 className="h-3.5 w-3.5" />
      </button>
    </BubbleMenu>
  )
}
