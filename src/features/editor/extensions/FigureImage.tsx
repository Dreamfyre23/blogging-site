import Image from '@tiptap/extension-image'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { ImageNodeView } from '@/features/editor/components/ImageNodeView'

export const FigureImage = Image.extend({
  name: 'image',

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
      title: { default: null },
      caption: { default: '' },
      align: {
        default: 'center',
        parseHTML: (element) => element.getAttribute('data-align') || 'center',
        renderHTML: (attributes) => ({ 'data-align': attributes.align }),
      },
      width: {
        default: 100,
        parseHTML: (element) => {
          const raw = Number(element.getAttribute('data-width'))
          return Number.isFinite(raw) && raw >= 25 && raw <= 100 ? raw : 100
        },
        renderHTML: (attributes) => ({ 'data-width': String(attributes.width) }),
      },
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView)
  },
})
