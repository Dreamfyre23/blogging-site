import { NextResponse } from 'next/server'
import { buildRssResponse } from '@/lib/rss'
import { absoluteUrl } from '@/lib/site'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const revalidate = 300

export async function GET(
  _req: Request,
  context: { params: Promise<{ publicationSlug: string }> },
) {
  const { publicationSlug } = await context.params
  const supabase = await createServerSupabaseClient()
  if (!supabase) return new NextResponse('Unavailable', { status: 503 })

  const { data: pub } = await supabase
    .from('publications')
    .select('id, name, slug, description')
    .eq('slug', publicationSlug.toLowerCase())
    .maybeSingle()

  if (!pub) return new NextResponse('Not found', { status: 404 })

  const { data: articles } = await supabase
    .from('articles')
    .select(
      'title, slug, excerpt, published_at, author:profiles!articles_author_id_fkey(display_name)',
    )
    .eq('publication_id', pub.id)
    .eq('status', 'published')
    .eq('visibility', 'public')
    .order('published_at', { ascending: false })
    .limit(50)

  const items = (articles ?? []).map((row) => {
    const author = Array.isArray(row.author) ? row.author[0] : row.author
    return {
      title: row.title,
      link: absoluteUrl(`/p/${pub.slug}/${row.slug}`),
      description: row.excerpt,
      pubDate: row.published_at,
      author: author?.display_name ?? null,
    }
  })

  return buildRssResponse({
    title: pub.name,
    link: absoluteUrl(`/p/${pub.slug}`),
    feedUrl: absoluteUrl(`/p/${pub.slug}/feed.xml`),
    description: pub.description ?? `Articles published in ${pub.name}.`,
    items,
  })
}
