import { ArrowUpRight, FileText, Users } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card } from '@/components/ui/card'
import { publicationPath } from '@/lib/routes'
import { formatCompactNumber } from '@/utils/format'
import type { Publication } from '@/types'
import { cn } from '@/lib/utils'

interface PublicationCardProps {
  publication: Publication
  variant?: 'public' | 'dashboard'
  onManage?: (publication: Publication) => void
  className?: string
}

export function PublicationCard({
  publication,
  variant = 'public',
  onManage,
  className,
}: PublicationCardProps) {
  return (
    <Card
      className={cn(
        'group flex flex-col overflow-hidden transition-all hover:border-primary/30 hover:shadow-xs',
        className,
      )}
    >
      <div className="relative h-24 overflow-hidden bg-muted">
        <img
          src={publication.bannerUrl}
          alt=""
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex flex-1 flex-col p-5 pt-0">
        <div className="relative z-10 -mt-6 mb-3 flex items-end justify-between gap-3">
          <span
            style={{ backgroundColor: publication.accentColor }}
            className="flex h-12 w-12 items-center justify-center rounded-xl border-4 border-card text-sm font-bold text-white shadow-xs"
          >
            {publication.initials}
          </span>
          {variant === 'public' && (
            <Link
              href={publicationPath(publication.slug)}
              className="mt-7 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              Visit
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
        <Link href={publicationPath(publication.slug)} className="space-y-1">
          <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
            {publication.name}
          </h3>
          <p className="text-xs text-muted-foreground">{publication.domain}</p>
        </Link>
        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {publication.description}
        </p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {formatCompactNumber(publication.followersCount)}
            </span>
            <span className="inline-flex items-center gap-1">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {publication.articlesCount} articles
            </span>
          </div>
          {variant === 'dashboard' && (
            <div className="flex items-center gap-2">
              <Link
                href={publicationPath(publication.slug)}
                className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
              >
                View
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onManage?.(publication)}
              >
                Manage
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
