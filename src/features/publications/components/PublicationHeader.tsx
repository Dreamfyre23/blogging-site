'use client'

import { useState } from 'react'
import { FileText, Globe, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCompactNumber } from '@/utils/format'
import type { Publication } from '@/types'

interface PublicationHeaderProps {
  publication: Publication
}

export function PublicationHeader({ publication }: PublicationHeaderProps) {
  const [subscribed, setSubscribed] = useState(false)

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="relative h-40 overflow-hidden bg-muted sm:h-52">
        <img src={publication.bannerUrl} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="px-6 pb-6">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
            <span
              style={{ backgroundColor: publication.accentColor }}
              className="-mt-10 flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-card text-2xl font-bold text-white shadow-sm"
            >
              {publication.initials}
            </span>
            <div className="pt-1 sm:pt-3 sm:pb-0.5">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {publication.name}
              </h1>
              <p className="text-sm text-muted-foreground">{publication.tagline}</p>
            </div>
          </div>
          <Button
            className="self-start sm:self-end"
            variant={subscribed ? 'secondary' : 'default'}
            onClick={() => setSubscribed((prev) => !prev)}
          >
            {subscribed ? 'Subscribed' : 'Subscribe'}
          </Button>
        </div>

        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          {publication.description}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground sm:text-sm">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4" aria-hidden="true" />
            <strong className="font-semibold text-foreground tabular-nums">
              {formatCompactNumber(publication.followersCount + (subscribed ? 1 : 0))}
            </strong>{' '}
            followers
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-4 w-4" aria-hidden="true" />
            <strong className="font-semibold text-foreground tabular-nums">
              {publication.articlesCount}
            </strong>{' '}
            published articles
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Globe className="h-4 w-4" aria-hidden="true" />
            {publication.domain}
          </span>
        </div>
      </div>
    </div>
  )
}
