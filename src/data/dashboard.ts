import type { ApiTokenPlaceholder, DashboardStats, ViewsDataPoint } from '@/types'
import { ARTICLES, CURRENT_USER } from '.'

const authorArticles = ARTICLES.filter((article) => article.authorId === CURRENT_USER.id)
const published = authorArticles.filter((article) => article.status === 'published')
const drafts = authorArticles.filter((article) => article.status === 'draft')
const totalViews = published.reduce((sum, article) => sum + article.viewsCount, 0)

export const DASHBOARD_STATS: DashboardStats = {
  totalArticles: authorArticles.length,
  publishedArticles: published.length,
  draftArticles: drafts.length,
  totalViews,
  viewsChangePercent: 18.4,
  followersCount: CURRENT_USER.followersCount,
  followersChangePercent: 6.2,
}

export const VIEWS_SERIES: ViewsDataPoint[] = [
  { label: 'Mon', views: 1240 },
  { label: 'Tue', views: 1680 },
  { label: 'Wed', views: 1490 },
  { label: 'Thu', views: 2150 },
  { label: 'Fri', views: 1920 },
  { label: 'Sat', views: 1380 },
  { label: 'Sun', views: 1760 },
]

export const API_TOKENS_PLACEHOLDER: ApiTokenPlaceholder[] = [
  {
    id: 'tok-1',
    name: 'CI Publishing Pipeline',
    prefix: 'bp_live_8f2a••••••••',
    scopes: ['articles:read', 'articles:write', 'articles:publish'],
    createdAt: '2026-10-14',
    lastUsedAt: '2026-12-19',
  },
  {
    id: 'tok-2',
    name: 'Local Draft Sync',
    prefix: 'bp_dev_31c9••••••••',
    scopes: ['articles:read', 'drafts:write'],
    createdAt: '2026-11-28',
    lastUsedAt: '2026-12-15',
  },
]
