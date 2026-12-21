import { NextResponse } from 'next/server'

export interface RssFeedItem {
  title: string
  link: string
  description?: string | null
  pubDate?: string | null
  author?: string | null
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildRssResponse(options: {
  title: string
  link: string
  feedUrl: string
  description: string
  items: RssFeedItem[]
}): NextResponse {
  const itemsXml = options.items
    .map(
      (item) => `
    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.link)}</guid>
      ${item.description ? `<description>${escapeXml(item.description)}</description>` : ''}
      ${item.pubDate ? `<pubDate>${escapeXml(new Date(item.pubDate).toUTCString())}</pubDate>` : ''}
      ${item.author ? `<author>${escapeXml(item.author)}</author>` : ''}
    </item>`,
    )
    .join('')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(options.title)}</title>
    <link>${escapeXml(options.link)}</link>
    <description>${escapeXml(options.description)}</description>
    <language>en-us</language>
    <atom:link href="${escapeXml(options.feedUrl)}" rel="self" type="application/rss+xml" />${itemsXml}
  </channel>
</rss>`

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
