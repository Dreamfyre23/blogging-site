import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { ArticlePageView, buildArticleMetadata } from '@/components/articles/ArticlePageView'
import { getRelatedPublicArticles, resolveDirectArticle } from '@/lib/publicQueries'

export const revalidate = 60

interface ArticlePageProps {
  params: Promise<{ handle: string; slug: string }>
}

function parseHandle(raw: string): string | null {
  const decoded = decodeURIComponent(raw)
  if (!decoded.startsWith('@') || decoded.length <= 1) return null
  return decoded.slice(1).toLowerCase()
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { handle, slug } = await params
  const username = parseHandle(handle)
  if (!username) return {}

  const { article } = await resolveDirectArticle('author', username, slug)
  if (!article) return { title: 'Article not found' }

  return buildArticleMetadata(article)
}

export default async function Page({ params }: ArticlePageProps) {
  const { handle, slug } = await params
  const username = parseHandle(handle)
  if (!username) notFound()

  const { article, redirectPath } = await resolveDirectArticle('author', username, slug)
  if (redirectPath) {
    permanentRedirect(redirectPath)
  }
  if (!article) notFound()

  const related = await getRelatedPublicArticles(article.id, article.publication?.id ?? null, 3)
  return <ArticlePageView article={article} related={related} />
}
