'use client'

import { Menu, PenSquare } from 'lucide-react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { NotificationBell } from '@/features/engagement/components/NotificationBell'
import { ROUTES } from '@/lib/routes'

interface DashboardHeaderProps {
  onMenuClick: () => void
}

export function DashboardHeader({ onMenuClick }: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">Workspace</span>
          <Badge variant="outline" className="hidden sm:inline-flex">
            Draft editor active
          </Badge>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <NotificationBell />
        <Link href={`${ROUTES.dashboardArticles}/new`} className={buttonVariants({ size: 'sm' })}>
          <PenSquare className="h-4 w-4" aria-hidden="true" />
          Write article
        </Link>
      </div>
    </header>
  )
}
