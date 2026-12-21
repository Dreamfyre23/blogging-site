'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, BookOpen, Loader2, Plus, Settings, Users } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { getMyPublications } from '@/features/publications/services/publicationService'
import { ROLE_META } from '@/features/publications/utils/validation'
import { publicationPath, ROUTES } from '@/lib/routes'
import type { PublicationWithRole } from '@/features/publications/types'
import { cn } from '@/lib/utils'

interface LoadState {
  userId: string | null
  items: PublicationWithRole[]
  error: string | null
}

export function DashboardPublicationsPage() {
  const { user } = useAuth()
  const [state, setState] = useState<LoadState>({ userId: null, items: [], error: null })

  useEffect(() => {
    if (!user) return
    let active = true

    async function load() {
      const result = await getMyPublications(user!.id)
      if (!active) return
      setState({
        userId: user!.id,
        items: result.items,
        error: result.error ?? null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [user])

  const loading = Boolean(user && state.userId !== user.id)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Publications"
        description="Create and manage publications you own or collaborate on."
        action={
          <Link href={`${ROUTES.dashboardPublications}/new`} className={buttonVariants()}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New publication
          </Link>
        }
      />

      {state.error && <AuthStatusAlert variant="error" message={state.error} />}

      {loading ? (
        <Card className="p-10">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            Loading your publications...
          </div>
        </Card>
      ) : state.items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No publications yet"
          description="Create a publication to organize articles under a shared brand, invite contributors, and define categories."
          action={
            <Link href={`${ROUTES.dashboardPublications}/new`} className={buttonVariants()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create your first publication
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {state.items.map(({ publication, role }) => {
            const roleInfo = ROLE_META[role]
            const manageBase = `${ROUTES.dashboardPublications}/${publication.id}`
            return (
              <Card
                key={publication.id}
                className="group flex flex-col overflow-hidden transition-all hover:border-primary/30 hover:shadow-xs"
              >
                <div className="relative h-24 overflow-hidden bg-gradient-to-br from-primary/20 via-accent to-secondary">
                  {publication.cover_image_url && (
                    <img
                      src={publication.cover_image_url}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5 pt-0">
                  <div className="relative z-10 -mt-6 mb-3 flex items-end justify-between gap-3">
                    {publication.logo_url ? (
                      <img
                        src={publication.logo_url}
                        alt={publication.name}
                        className="h-12 w-12 rounded-xl border-4 border-card bg-muted object-cover shadow-xs"
                      />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl border-4 border-card bg-primary text-sm font-bold text-primary-foreground shadow-xs">
                        {publication.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <Badge variant={roleInfo.badgeVariant}>{roleInfo.label}</Badge>
                  </div>

                  <Link href={manageBase} className="space-y-1">
                    <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                      {publication.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">/p/{publication.slug}</p>
                  </Link>

                  {publication.description && (
                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {publication.description}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={manageBase}
                        className={cn(buttonVariants({ variant: 'default', size: 'sm' }))}
                      >
                        Manage
                      </Link>
                      <Link
                        href={`${manageBase}/members`}
                        className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }))}
                        title="Members"
                        aria-label={`Manage members for ${publication.name}`}
                      >
                        <Users className="h-4 w-4" />
                      </Link>
                      <Link
                        href={`${manageBase}/settings`}
                        className={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }))}
                        title="Settings"
                        aria-label={`Settings for ${publication.name}`}
                      >
                        <Settings className="h-4 w-4" />
                      </Link>
                    </div>
                    <Link
                      href={publicationPath(publication.slug)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                    >
                      Public page
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
