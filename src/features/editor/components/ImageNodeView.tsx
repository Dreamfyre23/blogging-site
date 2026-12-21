'use client'

import { useRef, useState } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { AlignCenter, AlignLeft, AlignRight, Maximize2, Trash2 } from 'lucide-react'
import type { ImageAlignment } from '@/features/editor/types'
import { cn } from '@/lib/utils'

export function ImageNodeView({ node, updateAttributes, deleteNode, selected, editor }: NodeViewProps) {
  const src = String(node.attrs.src ?? '')
  const alt = String(node.attrs.alt ?? '')
  const caption = String(node.attrs.caption ?? '')
  const align = (node.attrs.align as ImageAlignment) || 'center'
  const width = typeof node.attrs.width === 'number' ? node.attrs.width : 100
  const isEditable = editor.isEditable
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [resizing, setResizing] = useState(false)

  function startResize(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    const startX = event.clientX
    const startWidth = width
    const parentWidth = containerRef.current?.parentElement?.clientWidth ?? 700
    setResizing(true)

    function onMove(moveEvent: MouseEvent) {
      const deltaX = moveEvent.clientX - startX
      const deltaPercent = (deltaX / parentWidth) * 100
      const nextWidth = Math.min(100, Math.max(25, Math.round(startWidth + deltaPercent)))
      updateAttributes({ width: nextWidth })
    }

    function onUp() {
      setResizing(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const alignClass =
    align === 'left'
      ? 'mr-auto'
      : align === 'right'
        ? 'ml-auto'
        : 'mx-auto'

  const effectiveWidth = align === 'full' ? 100 : width

  return (
    <NodeViewWrapper
      ref={containerRef}
      className={cn('my-6 block', align === 'full' ? 'w-full' : '')}
      data-drag-handle
    >
      <figure
        style={{ width: `${effectiveWidth}%` }}
        className={cn(
          'relative rounded-xl transition-shadow',
          alignClass,
          isEditable && selected && 'ring-2 ring-primary ring-offset-2',
          resizing && 'select-none',
        )}
      >
        <img
          src={src}
          alt={alt}
          className="block w-full rounded-xl border border-border object-cover"
          draggable={false}
        />

        {isEditable && selected && (
          <>
            <div className="absolute left-2 top-2 flex items-center gap-0.5 rounded-lg border border-border bg-background/95 p-1 shadow-md backdrop-blur-sm">
              {(['left', 'center', 'right', 'full'] as ImageAlignment[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateAttributes({ align: mode, width: mode === 'full' ? 100 : width })}
                  title={`Align ${mode}`}
                  aria-label={`Align ${mode}`}
                  className={cn(
                    'rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer',
                    align === mode && 'bg-accent text-accent-foreground',
                  )}
                >
                  {mode === 'left' && <AlignLeft className="h-3.5 w-3.5" />}
                  {mode === 'center' && <AlignCenter className="h-3.5 w-3.5" />}
                  {mode === 'right' && <AlignRight className="h-3.5 w-3.5" />}
                  {mode === 'full' && <Maximize2 className="h-3.5 w-3.5" />}
                </button>
              ))}
              <span className="mx-0.5 h-4 w-px bg-border" />
              <button
                type="button"
                onClick={deleteNode}
                title="Remove image"
                aria-label="Remove image"
                className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {align !== 'full' && (
              <button
                type="button"
                onMouseDown={startResize}
                title="Drag to resize"
                aria-label="Resize image"
                className="absolute bottom-2 right-2 h-4 w-4 cursor-ew-resize rounded-sm border border-primary bg-background shadow-sm"
              />
            )}
          </>
        )}

        {isEditable ? (
          <figcaption className="mt-2 space-y-1">
            <input
              type="text"
              value={caption}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
              placeholder="Write a caption (optional)..."
              className="w-full bg-transparent text-center text-xs text-muted-foreground placeholder:text-muted-foreground/60 focus:outline-none"
            />
            {selected && (
              <input
                type="text"
                value={alt}
                onChange={(e) => updateAttributes({ alt: e.target.value })}
                placeholder="Alt text for accessibility..."
                className="mx-auto block w-full max-w-sm rounded-md border border-border bg-muted/40 px-2 py-1 text-center text-[11px] text-foreground placeholder:text-muted-foreground/70 focus:border-ring focus:outline-none"
              />
            )}
          </figcaption>
        ) : caption ? (
          <figcaption className="mt-2 text-center text-xs text-muted-foreground">
            {caption}
          </figcaption>
        ) : null}
      </figure>
    </NodeViewWrapper>
  )
}
