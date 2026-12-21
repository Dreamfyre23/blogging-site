import Link from 'next/link'
import { BrandLogo } from '@/components/common/BrandLogo'
import { APP_CONFIG } from '@/config/app'
import { ROUTES, publicationPath } from '@/lib/routes'

export function PublicFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-muted/25">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <BrandLogo />
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              {APP_CONFIG.tagline}
            </p>
          </div>
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Platform
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href={ROUTES.explore} className="hover:text-foreground transition-colors">
                  Explore
                </Link>
              </li>
              <li>
                <Link href={ROUTES.search} className="hover:text-foreground transition-colors">
                  Search
                </Link>
              </li>
              <li>
                <Link
                  href={publicationPath('engineering-journal')}
                  className="hover:text-foreground transition-colors"
                >
                  Engineering Journal
                </Link>
              </li>
              <li>
                <Link href={ROUTES.dashboard} className="hover:text-foreground transition-colors">
                  Creator Dashboard
                </Link>
              </li>
            </ul>
          </div>
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Developers &amp; Feeds
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link
                  href={ROUTES.dashboardDeveloper}
                  className="hover:text-foreground transition-colors"
                >
                  API &amp; Tokens
                </Link>
              </li>
              <li>
                <a href="/feed.xml" className="hover:text-foreground transition-colors">
                  RSS Feed
                </a>
              </li>
              <li>
                <a href="/sitemap.xml" className="hover:text-foreground transition-colors">
                  Sitemap
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {APP_CONFIG.name}.</p>
          <p>Built with Next.js, React, TypeScript, Tailwind CSS &amp; Supabase.</p>
        </div>
      </div>
    </footer>
  )
}
