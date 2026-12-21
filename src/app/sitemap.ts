import type { MetadataRoute } from 'next'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { articleCanonicalPath } from '@/lib/publicQueries'
import { absoluteUrl } from '@/lib/site'

export const revalidate = 300

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), changeFrequency: 'daily', priority: 1.0 },
    { url: absoluteUrl('/explore'), changeFrequency: 'daily', priority: 0.9 },
    { url: absoluteUrl('/search'), changeFrequency: 'weekly', priority: 0.6 },
    { url: absoluteUrl('/developers/ai-agents'), changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/developers/mcp'), changeFrequency: 'monthly', priority: 0.75 },
  ]

  const supabase = await createServerSupabaseClient()
  if (!supabase) return entries

  // Bounded queries keep memory usage predictable; RLS excludes drafts, scheduled, archived, unlisted.
  const [articlesRes, profilesRes, pubsRes, tagsRes] = await Promise.all([
    supabase
      .from('articles')
      .select(
        'slug, updated_at, published_at, author:profiles!articles_author_id_fkey(username), publication:publications(slug)',
      )
      .eq('status', 'published')
      .eq('visibility', 'public')
      .order('published_at', { ascending: false })
      .limit(1000),
    supabase.from('profiles').select('username, updated_at').limit(500),
    supabase.from('publications').select('slug, updated_at').limit(200),
    supabase.from('tags').select('slug').limit(200),
  ])

  for (const pub of pubsRes.data ?? []) {
    entries.push({
      url: absoluteUrl(`/p/${pub.slug}`),
      lastModified: pub.updated_at,
      changeFrequency: 'weekly',
      priority: 0.8,
    })
  }

  for (const profile of profilesRes.data ?? []) {
    entries.push({
      url: absoluteUrl(`/@${profile.username}`),
      lastModified: profile.updated_at,
      changeFrequency: 'weekly',
      priority: 0.7,
    })
  }

  for (const tag of tagsRes.data ?? []) {
    entries.push({
      url: absoluteUrl(`/search?tag=${encodeURIComponent(tag.slug)}`),
      changeFrequency: 'weekly',
      priority: 0.5,
    })
  }

  for (const article of articlesRes.data ?? []) {
    const author = Array.isArray(article.author) ? article.author[0] : article.author
    if (!author?.username) continue
    const pub = Array.isArray(article.publication) ? article.publication[0] : article.publication
    entries.push({
      url: absoluteUrl(
        articleCanonicalPath({ slug: article.slug, author, publication: pub ?? null }),
      ),
      lastModified: article.updated_at ?? article.published_at ?? undefined,
      changeFrequency: 'monthly',
      priority: 0.85,
    })
  }

  return entries
}
