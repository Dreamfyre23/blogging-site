'use client'

import { useEffect, useState } from 'react'
import { BookOpen, FileEdit, FileText, Globe, Loader2, Settings, Users } from 'lucide-react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { EmptyState } from '@/components/common/EmptyState'
import { StatCard } from '@/components/common/StatCard'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { PublicationNavHeader } from '@/features/publications/components/PublicationNavHeader'
import {
  getPublicationArticleCounts,
  getPublicationForMember,
  getPublicationMembers,
} from '@/features/publications/services/publicationService'
import { canEditPublication, ROLE_META } from '@/features/publications/utils/validation'
import { ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'
import type { PublicationWithRole } from '@/features/publications/types'

interface LoadState {
  key: string | null
  item: PublicationWithRole | null
  membersCount: number
  counts: { total: number; published: number; drafts: number }
  notFound: boolean
  error: string | null
}

export function DashboardPublicationDetailPage() {
  const params = useParams<{ publicationId: string }>()
  const publicationId = params?.publicationId ?? ''
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const notice = searchParams.get('notice')
  const [state, setState] = useState<LoadState>({
    key: null,
    item: null,
    membersCount: 0,
    counts: { total: 0, published: 0, drafts: 0 },
    notFound: false,
    error: null,
  })

  const currentKey = user ? `${user.id}:${publicationId}` : null

  useEffect(() => {
    if (!user || !publicationId) return
    let active = true

    async function load() {
      const res = await getPublicationForMember(publicationId, user!.id)
      if (!active) return

      if (res.error || res.notFound || !res.item) {
        setState({
          key: `${user!.id}:${publicationId}`,
          item: null,
          membersCount: 0,
          counts: { total: 0, published: 0, drafts: 0 },
          notFound: Boolean(res.notFound),
          error: res.error ?? null,
        })
        return
      }

      const [membersRes, counts] = await Promise.all([
        getPublicationMembers(publicationId),
        getPublicationArticleCounts(publicationId),
      ])
      if (!active) return

      setState({
        key: `${user!.id}:${publicationId}`,
        item: res.item,
        membersCount: membersRes.members.length,
        counts,
        notFound: false,
        error: null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [publicationId, user])

  if (currentKey && state.key !== currentKey) {
    return (
      <Card className="p-10">
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading publication...
        </div>
      </Card>
    )
  }

  if (state.notFound || !state.item) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Publication not found"
        description={
          state.error ??
          'You may not have access to this publication or it may have been deleted.'
        }
        action={
          <Link href={ROUTES.dashboardPublications} className={buttonVariants({ variant: 'outline' })}>
            Back to publications
          </Link>
        }
      />
    )
  }

  const { publication, role } = state.item
  const roleInfo = ROLE_META[role]
  const manageBase = `${ROUTES.dashboardPublications}/${publication.id}`

  return (
    <div className="space-y-6">
      <PublicationNavHeader publication={publication} role={role} />

      {notice && <AuthStatusAlert variant="success" message={notice} />}

      {publication.cover_image_url && (
        <div className="aspect-[16/5] overflow-hidden rounded-xl border border-border bg-muted">
          <img
            src={publication.cover_image_url}
            alt=""
            className="h-full w-full object-cover"
          />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total articles" value={state.counts.total} icon={FileText} />
        <StatCard label="Published" value={state.counts.published} icon={BookOpen} />
        <StatCard label="Drafts" value={state.counts.drafts} icon={FileEdit} />
        <StatCard label="Members" value={state.membersCount} icon={Users} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>About this publication</CardTitle>
            <CardDescription>Created {formatDate(publication.created_at)}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="leading-relaxed text-muted-foreground">
              {publication.description || 'No description added yet.'}
            </p>
            {publication.website_url && (
              <a
                href={publication.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                {publication.website_url.replace(/^https?:\/\//, '')}
              </a>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your permissions ({roleInfo.label})</CardTitle>
            <CardDescription>{roleInfo.description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link
              href={`${manageBase}/members`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Team members
            </Link>
            {canEditPublication(role) && (
              <Link
                href={`${manageBase}/settings`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                Edit settings
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
