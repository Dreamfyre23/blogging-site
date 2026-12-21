import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import { Placeholder, CharacterCount } from '@tiptap/extensions'
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import type { AnyExtension } from '@tiptap/core'
import { FigureImage } from '@/features/editor/extensions/FigureImage'
import { lowlight } from '@/features/editor/extensions/lowlight'

export function createEditorExtensions(editable = true): AnyExtension[] {
  return [
    StarterKit.configure({
      // Disable bundled codeBlock in favor of syntax-highlighted CodeBlockLowlight.
      // StarterKit v3 already bundles Underline and Link.
      codeBlock: false,
      heading: { levels: [1, 2, 3, 4] },
      link: {
        openOnClick: !editable,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
          class: 'text-primary underline underline-offset-4 hover:opacity-80',
        },
      },
    }),
    CodeBlockLowlight.configure({
      lowlight,
      defaultLanguage: 'plaintext',
    }),
    FigureImage,
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    Highlight.configure({
      multicolor: false,
    }),
    Placeholder.configure({
      placeholder: ({ node }) => {
        if (node.type.name === 'heading') return 'Heading...'
        return "Write your story, or type '/' for commands..."
      },
    }),
    CharacterCount,
    Table.configure({
      resizable: true,
    }),
    TableRow,
    TableHeader,
    TableCell,
    Subscript,
    Superscript,
  ]
}
