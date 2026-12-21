'use client'

import { useState, type FormEvent } from 'react'
import { LogOut, Menu, Search, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { BrandLogo } from '@/components/common/BrandLogo'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { NotificationBell } from '@/features/engagement/components/NotificationBell'
import { authorPath, ROUTES, searchPath } from '@/lib/routes'
import { cn } from '@/lib/utils'

const navLinks = [
  { to: ROUTES.explore, label: 'Explore' },
  { to: ROUTES.feed, label: 'Feed' },
  { to: `${ROUTES.explore}#topics`, label: 'Topics' },
]

export function PublicHeader() {
  const [query, setQuery] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const router = useRouter()
  const pathname = usePathname()
  const { isAuthenticated, isLoading, profile, user, signOut } = useAuth()

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'Account'
  const profileHref = profile?.username ? authorPath(profile.username) : ROUTES.dashboardSettings

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    router.push(searchPath(query))
    setMobileOpen(false)
  }

  async function handleSignOut() {
    await signOut()
    setMobileOpen(false)
    router.replace(ROUTES.home)
    router.refresh()
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <BrandLogo />
          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {navLinks.map((item) => {
              const isActive = !item.to.includes('#') && pathname === item.to
              return (
                <Link
                  key={item.label}
                  href={item.to}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-muted text-foreground'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <form onSubmit={handleSearchSubmit} className="hidden flex-1 max-w-sm lg:block" role="search">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search articles, authors, topics..."
              aria-label="Search articles, authors, and topics"
              className="pl-9 bg-muted/50 border-transparent focus-visible:bg-background focus-visible:border-ring"
            />
          </div>
        </form>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href={ROUTES.search}
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'lg:hidden')}
            aria-label="Search"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          {!isLoading && isAuthenticated ? (
            <>
              <NotificationBell />
              <Link href={ROUTES.dashboard} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                Dashboard
              </Link>
              <Link
                href={profileHref}
                className="inline-flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Avatar name={displayName} src={profile?.avatar_url ?? undefined} size="xs" />
                <span className="max-w-[110px] truncate">{displayName}</span>
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Link href={ROUTES.login} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                Sign in
              </Link>
              <Link href={ROUTES.signup} className={buttonVariants({ variant: 'default', size: 'sm' })}>
                Get started
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <Link
            href={ROUTES.search}
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            aria-label="Search"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-background px-4 py-4 md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-3" role="search">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search articles, authors, topics..."
                aria-label="Search"
                className="pl-9"
              />
            </div>
          </form>
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                href={item.to}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
              >
                {item.label}
              </Link>
            ))}
            {isAuthenticated && (
              <>
                <Link
                  href={ROUTES.dashboardBookmarks}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Saved Articles
                </Link>
                <Link
                  href={ROUTES.dashboardNotifications}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Notifications
                </Link>
                <Link
                  href={ROUTES.dashboard}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Dashboard
                </Link>
                <Link
                  href={profileHref}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
                >
                  Profile ({displayName})
                </Link>
              </>
            )}
          </nav>
          <div className="mt-4 flex gap-2 border-t border-border pt-4">
            {isAuthenticated ? (
              <Button variant="outline" className="flex-1" onClick={() => void handleSignOut()}>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </Button>
            ) : (
              <>
                <Link
                  href={ROUTES.login}
                  onClick={() => setMobileOpen(false)}
                  className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
                >
                  Sign in
                </Link>
                <Link
                  href={ROUTES.signup}
                  onClick={() => setMobileOpen(false)}
                  className={cn(buttonVariants({ variant: 'default' }), 'flex-1')}
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
