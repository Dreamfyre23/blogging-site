import type { JSONContent } from '@tiptap/core'

export function slugifyArticleTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)

  if (base.length >= 2) return base
  return `untitled-draft-${Date.now().toString(36)}`
}

export function slugifyTag(tag: string): string {
  return tag
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

export function normalizeTagList(rawTags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of rawTags) {
    const clean = tag.trim().replace(/\s+/g, ' ').slice(0, 50)
    const slug = slugifyTag(clean)
    if (!clean || !slug || seen.has(slug)) continue
    seen.add(slug)
    result.push(clean)
  }
  return result
}

export function calculateReadingTimeMinutes(wordCount: number): number {
  if (wordCount <= 0) return 1
  return Math.max(1, Math.ceil(wordCount / 225))
}

export function countWordsFromText(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).filter(Boolean).length
}

export function extractPlainTextFromJson(node: JSONContent | null | undefined): string {
  if (!node) return ''
  if (typeof node.text === 'string') return node.text
  if (!Array.isArray(node.content)) return ''
  return node.content.map((child) => extractPlainTextFromJson(child)).join(' ')
}

export const EMPTY_TIPTAP_DOC: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}
