'use client'

import {
  ArrowLeft,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Code2,
  FileEdit,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { BrandLogo } from '@/components/common/BrandLogo'
import { Avatar } from '@/components/ui/avatar'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { authorPath, ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

const sidebarItems = [
  { to: ROUTES.dashboard, label: 'Overview', icon: LayoutDashboard, end: true },
  { to: ROUTES.dashboardArticles, label: 'My Articles', icon: FileText, end: false },
  { to: ROUTES.dashboardDrafts, label: 'Drafts', icon: FileEdit, end: false },
  { to: ROUTES.dashboardPublications, label: 'Publications', icon: BookOpen, end: false },
  { to: ROUTES.dashboardBookmarks, label: 'Saved Articles', icon: Bookmark, end: false },
  { to: ROUTES.dashboardFollowing, label: 'Following', icon: Users, end: false },
  { to: ROUTES.dashboardNotifications, label: 'Notifications', icon: Bell, end: false },
  { to: ROUTES.dashboardHistory, label: 'Reading History', icon: History, end: false },
  { to: ROUTES.dashboardAnalytics, label: 'Analytics', icon: BarChart3, end: false },
  { to: ROUTES.dashboardSettings, label: 'Settings', icon: Settings, end: false },
  { to: ROUTES.dashboardDeveloper, label: 'Developer / API', icon: Code2, end: false },
]

interface DashboardSidebarProps {
  open: boolean
  onClose: () => void
}

export function DashboardSidebar({ open, onClose }: DashboardSidebarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { profile, user, signOut } = useAuth()

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'Author'
  const username = profile?.username ? `@${profile.username}` : user?.email ?? ''
  const profileLink = profile?.username ? authorPath(profile.username) : ROUTES.dashboardSettings

  async function handleSignOut() {
    await signOut()
    onClose()
    router.replace(ROUTES.home)
    router.refresh()
  }

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-[1px] lg:hidden"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card transition-transform duration-200 lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <BrandLogo to={ROUTES.home} />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {sidebarItems.map((item) => {
            const Icon = item.icon
            const isActive = item.end
              ? pathname === item.to
              : pathname === item.to || pathname.startsWith(`${item.to}/`)
            return (
              <Link
                key={item.to}
                href={item.to}
                onClick={onClose}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          <Link
            href={ROUTES.home}
            onClick={onClose}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to public site
          </Link>

          <Link
            href={profileLink}
            onClick={onClose}
            className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-3 py-2.5 transition-colors hover:bg-muted"
          >
            <Avatar name={displayName} src={profile?.avatar_url ?? undefined} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
              <p className="truncate text-[11px] text-muted-foreground">{username}</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  )
}
