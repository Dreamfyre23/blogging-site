import { NextResponse } from 'next/server'
import { buildRssResponse } from '@/lib/rss'
import { absoluteUrl } from '@/lib/site'
import { articleCanonicalPath } from '@/lib/publicQueries'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const revalidate = 300

export async function GET(
  _req: Request,
  context: { params: Promise<{ handle: string }> },
) {
  const { handle } = await context.params
  const decoded = decodeURIComponent(handle)
  if (!decoded.startsWith('@') || decoded.length <= 1) {
    return new NextResponse('Not found', { status: 404 })
  }
  const username = decoded.slice(1).toLowerCase()

  const supabase = await createServerSupabaseClient()
  if (!supabase) return new NextResponse('Unavailable', { status: 503 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, display_name, bio')
    .eq('username', username)
    .maybeSingle()

  if (!profile) return new NextResponse('Not found', { status: 404 })

  const { data: articles } = await supabase
    .from('articles')
    .select('title, slug, excerpt, published_at, publication:publications(slug)')
    .eq('author_id', profile.id)
    .eq('status', 'published')
    .eq('visibility', 'public')
    .order('published_at', { ascending: false })
    .limit(50)

  const items = (articles ?? []).map((row) => {
    const pub = Array.isArray(row.publication) ? row.publication[0] : row.publication
    return {
      title: row.title,
      link: absoluteUrl(
        articleCanonicalPath({
          slug: row.slug,
          author: { username: profile.username },
          publication: pub ?? null,
        }),
      ),
      description: row.excerpt,
      pubDate: row.published_at,
      author: profile.display_name,
    }
  })

  return buildRssResponse({
    title: `${profile.display_name} (@${profile.username})`,
    link: absoluteUrl(`/@${profile.username}`),
    feedUrl: absoluteUrl(`/@${profile.username}/feed.xml`),
    description: profile.bio ?? `Articles written by ${profile.display_name}.`,
    items,
  })
}
