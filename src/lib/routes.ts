export const ROUTES = {
  home: '/',
  explore: '/explore',
  feed: '/feed',
  search: '/search',
  login: '/login',
  signup: '/signup',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  dashboard: '/dashboard',
  dashboardArticles: '/dashboard/articles',
  dashboardDrafts: '/dashboard/drafts',
  dashboardPublications: '/dashboard/publications',
  dashboardBookmarks: '/dashboard/bookmarks',
  dashboardFollowing: '/dashboard/following',
  dashboardNotifications: '/dashboard/notifications',
  dashboardHistory: '/dashboard/history',
  dashboardAnalytics: '/dashboard/analytics',
  dashboardSettings: '/dashboard/settings',
  dashboardDeveloper: '/dashboard/developer',
  aiAgentsDocs: '/developers/ai-agents',
  mcpDocs: '/developers/mcp',
} as const

export function authorPath(username: string): string {
  return `/@${username.replace(/^@/, '')}`
}

export function articlePath(username: string, slug: string): string {
  return `/@${username.replace(/^@/, '')}/${slug}`
}

export function publicationPath(slug: string): string {
  return `/p/${slug}`
}

export function topicExplorePath(topicSlug: string): string {
  return `/explore?topic=${encodeURIComponent(topicSlug)}`
}

export function searchPath(query: string): string {
  return query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : ROUTES.search
}
