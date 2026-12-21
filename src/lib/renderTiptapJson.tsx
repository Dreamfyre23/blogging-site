import { Fragment, type ReactNode } from 'react'
import type { Json } from '@/types/database.types'

interface TiptapMark {
  type: string
  attrs?: Record<string, unknown>
}

interface TiptapNode {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  marks?: TiptapMark[]
  content?: TiptapNode[]
}

export interface TocItem {
  id: string
  text: string
  level: number
}

function safeHref(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed
  }
  return undefined
}

const ALLOWED_EMBED_HOSTS = [
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'codepen.io',
  'codesandbox.io',
]

function safeEmbedUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'https:') return undefined
    if (!ALLOWED_EMBED_HOSTS.includes(url.hostname)) return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

function extractNodeText(node: TiptapNode): string {
  if (typeof node.text === 'string') return node.text
  if (!Array.isArray(node.content)) return ''
  return node.content.map(extractNodeText).join('')
}

function headingSlug(text: string, seen: Map<string, number>): string {
  const base =
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'section'
  const count = seen.get(base) ?? 0
  seen.set(base, count + 1)
  return count === 0 ? base : `${base}-${count + 1}`
}

export function extractTocFromTiptapJson(content: Json | null | undefined): TocItem[] {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return []
  const items: TocItem[] = []
  const seen = new Map<string, number>()

  function walk(node: TiptapNode) {
    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 2)
      const text = extractNodeText(node).trim()
      if (text && level >= 2 && level <= 3) {
        items.push({ id: headingSlug(text, seen), text, level })
      }
      return
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child)
    }
  }

  walk(content as TiptapNode)
  return items
}

export function calculateReadingTimeFromJson(content: Json | null | undefined): number {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return 1
  const text = extractNodeText(content as TiptapNode).trim()
  if (!text) return 1
  const words = text.split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / 225))
}

export function extractPlainTextFromJson(content: Json | null | undefined, maxLen = 5000): string {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return ''
  return extractNodeText(content as TiptapNode).replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

function renderMarks(text: string, marks: TiptapMark[] | undefined, key: string): ReactNode {
  if (!marks || marks.length === 0) return text
  return marks.reduce<ReactNode>((acc, mark, index) => {
    const mKey = `${key}-m${index}`
    switch (mark.type) {
      case 'bold':
        return <strong key={mKey}>{acc}</strong>
      case 'italic':
        return <em key={mKey}>{acc}</em>
      case 'underline':
        return <u key={mKey}>{acc}</u>
      case 'strike':
        return <s key={mKey}>{acc}</s>
      case 'code':
        return <code key={mKey}>{acc}</code>
      case 'highlight':
        return <mark key={mKey}>{acc}</mark>
      case 'subscript':
        return <sub key={mKey}>{acc}</sub>
      case 'superscript':
        return <sup key={mKey}>{acc}</sup>
      case 'link': {
        const href = safeHref(mark.attrs?.href)
        if (!href) return <Fragment key={mKey}>{acc}</Fragment>
        return (
          <a
            key={mKey}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-4 hover:opacity-80"
          >
            {acc}
          </a>
        )
      }
      default:
        return <Fragment key={mKey}>{acc}</Fragment>
    }
  }, text)
}

export function RenderTiptapJson({ content }: { content: Json | null | undefined }) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return null
  }

  const seenHeadings = new Map<string, number>()

  function renderNode(node: TiptapNode, key: string): ReactNode {
    if (node.type === 'text') {
      return renderMarks(node.text ?? '', node.marks, key)
    }

    const children = (node.content ?? []).map((child, idx) => renderNode(child, `${key}-${idx}`))
    const textAlign =
      typeof node.attrs?.textAlign === 'string' &&
      ['left', 'center', 'right', 'justify'].includes(node.attrs.textAlign)
        ? (node.attrs.textAlign as 'left' | 'center' | 'right' | 'justify')
        : undefined
    const style = textAlign ? { textAlign } : undefined

    switch (node.type) {
      case 'doc':
        return <Fragment key={key}>{children}</Fragment>
      case 'paragraph':
        return (
          <p key={key} style={style}>
            {children.length > 0 ? children : <br />}
          </p>
        )
      case 'heading': {
        const level = Number(node.attrs?.level ?? 2)
        const text = extractNodeText(node).trim()
        const id = level >= 2 && level <= 3 && text ? headingSlug(text, seenHeadings) : undefined
        const cls = 'scroll-mt-24'
        if (level === 1) return <h1 key={key} id={id} style={style} className={cls}>{children}</h1>
        if (level === 3) return <h3 key={key} id={id} style={style} className={cls}>{children}</h3>
        if (level === 4) return <h4 key={key} style={style}>{children}</h4>
        return <h2 key={key} id={id} style={style} className={cls}>{children}</h2>
      }
      case 'bulletList':
        return <ul key={key}>{children}</ul>
      case 'orderedList':
        return <ol key={key}>{children}</ol>
      case 'listItem':
        return <li key={key}>{children}</li>
      case 'blockquote':
        return <blockquote key={key}>{children}</blockquote>
      case 'horizontalRule':
        return <hr key={key} />
      case 'hardBreak':
        return <br key={key} />
      case 'codeBlock': {
        const lang = typeof node.attrs?.language === 'string' ? node.attrs.language : 'plaintext'
        return (
          <pre key={key}>
            <code className={`language-${lang}`}>{children}</code>
          </pre>
        )
      }
      case 'image': {
        const src = safeHref(node.attrs?.src)
        if (!src) return null
        const alt = typeof node.attrs?.alt === 'string' ? node.attrs.alt : ''
        const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption : ''
        const align = typeof node.attrs?.align === 'string' ? node.attrs.align : 'center'
        const rawWidth = Number(node.attrs?.width)
        const width =
          Number.isFinite(rawWidth) && rawWidth >= 25 && rawWidth <= 100 ? rawWidth : 100
        const alignClass =
          align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : 'mx-auto'
        const effectiveWidth = align === 'full' ? 100 : width

        return (
          <figure key={key} style={{ width: `${effectiveWidth}%` }} className={`my-6 ${alignClass}`}>
            <img
              src={src}
              alt={alt}
              loading="lazy"
              className="block w-full rounded-xl border border-border object-cover"
            />
            {caption && (
              <figcaption className="mt-2 text-center text-xs text-muted-foreground">
                {caption}
              </figcaption>
            )}
          </figure>
        )
      }
      case 'embed':
      case 'iframe': {
        const src = safeEmbedUrl(node.attrs?.src)
        if (!src) return null
        const title = typeof node.attrs?.title === 'string' ? node.attrs.title : 'Embedded content'
        return (
          <div
            key={key}
            className="my-6 aspect-video overflow-hidden rounded-xl border border-border bg-muted"
          >
            <iframe
              src={src}
              title={title}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allowFullScreen
              className="h-full w-full"
            />
          </div>
        )
      }
      case 'table':
        return (
          <div key={key} className="my-6 overflow-x-auto">
            <table>
              <tbody>{children}</tbody>
            </table>
          </div>
        )
      case 'tableRow':
        return <tr key={key}>{children}</tr>
      case 'tableHeader':
        return <th key={key}>{children}</th>
      case 'tableCell':
        return <td key={key}>{children}</td>
      default:
        return <Fragment key={key}>{children}</Fragment>
    }
  }

  return <div className="tiptap tiptap-preview">{renderNode(content as TiptapNode, 'doc')}</div>
}
