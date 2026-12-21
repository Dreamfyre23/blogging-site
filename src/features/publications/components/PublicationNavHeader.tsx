'use client'

import { ArrowLeft, ExternalLink, LayoutDashboard, Settings, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { publicationPath, ROUTES } from '@/lib/routes'
import { ROLE_META } from '@/features/publications/utils/validation'
import type { PublicationRecord } from '@/features/publications/types'
import type { PublicationRole } from '@/types/database.types'
import { cn } from '@/lib/utils'

interface PublicationNavHeaderProps {
  publication: PublicationRecord
  role: PublicationRole
}

export function PublicationNavHeader({ publication, role }: PublicationNavHeaderProps) {
  const pathname = usePathname()
  const basePath = `/dashboard/publications/${publication.id}`
  const roleInfo = ROLE_META[role]

  const links = [
    { to: basePath, label: 'Overview', icon: LayoutDashboard, end: true },
    { to: `${basePath}/members`, label: 'Members', icon: Users, end: false },
    { to: `${basePath}/settings`, label: 'Settings', icon: Settings, end: false },
  ]

  return (
    <div className="space-y-4">
      <Link
        href={ROUTES.dashboardPublications}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to publications
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          {publication.logo_url ? (
            <img
              src={publication.logo_url}
              alt={publication.name}
              className="h-12 w-12 shrink-0 rounded-xl border border-border object-cover bg-muted"
            />
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground">
              {publication.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold tracking-tight text-foreground">
                {publication.name}
              </h1>
              <Badge variant={roleInfo.badgeVariant}>{roleInfo.label}</Badge>
            </div>
            <p className="truncate text-xs text-muted-foreground">/p/{publication.slug}</p>
          </div>
        </div>

        <Link
          href={publicationPath(publication.slug)}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          View public page
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <nav
        aria-label="Publication management"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-border"
      >
        {links.map((item) => {
          const Icon = item.icon
          const isActive = item.end ? pathname === item.to : pathname === item.to
          return (
            <Link
              key={item.to}
              href={item.to}
              className={cn(
                'relative inline-flex items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
