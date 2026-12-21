import { APP_CONFIG } from '@/config/app'
import { buildRssResponse } from '@/lib/rss'
import { absoluteUrl, getSiteUrl } from '@/lib/site'
import { articleCanonicalPath } from '@/lib/publicQueries'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export const revalidate = 300

export async function GET() {
  const supabase = await createServerSupabaseClient()
  const items = []

  if (supabase) {
    const { data } = await supabase
      .from('articles')
      .select(
        'title, slug, excerpt, published_at, author:profiles!articles_author_id_fkey(username, display_name), publication:publications(slug)',
      )
      .eq('status', 'published')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false })
      .limit(50)

    for (const row of data ?? []) {
      const author = Array.isArray(row.author) ? row.author[0] : row.author
      if (!author?.username) continue
      const pub = Array.isArray(row.publication) ? row.publication[0] : row.publication
      items.push({
        title: row.title,
        link: absoluteUrl(
          articleCanonicalPath({ slug: row.slug, author, publication: pub ?? null }),
        ),
        description: row.excerpt,
        pubDate: row.published_at,
        author: author.display_name,
      })
    }
  }

  return buildRssResponse({
    title: APP_CONFIG.name,
    link: getSiteUrl(),
    feedUrl: absoluteUrl('/feed.xml'),
    description: APP_CONFIG.tagline,
    items,
  })
}
