import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { ArticlePageView, buildArticleMetadata } from '@/components/articles/ArticlePageView'
import { getRelatedPublicArticles, resolveDirectArticle } from '@/lib/publicQueries'

export const revalidate = 60

interface PubArticlePageProps {
  params: Promise<{ publicationSlug: string; slug: string }>
}

export async function generateMetadata({ params }: PubArticlePageProps): Promise<Metadata> {
  const { publicationSlug, slug } = await params
  const { article } = await resolveDirectArticle('publication', publicationSlug, slug)
  if (!article) return { title: 'Article not found' }

  return buildArticleMetadata(article)
}

export default async function Page({ params }: PubArticlePageProps) {
  const { publicationSlug, slug } = await params
  const { article, redirectPath } = await resolveDirectArticle('publication', publicationSlug, slug)
  if (redirectPath) {
    permanentRedirect(redirectPath)
  }
  if (!article) notFound()

  const related = await getRelatedPublicArticles(article.id, article.publication?.id ?? null, 3)
  return <ArticlePageView article={article} related={related} />
}
