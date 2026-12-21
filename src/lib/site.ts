export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'http://localhost:3000'
  return raw.replace(/\/+$/, '')
}

export function absoluteUrl(path: string): string {
  const base = getSiteUrl()
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}
