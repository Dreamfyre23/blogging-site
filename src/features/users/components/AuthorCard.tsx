import Link from 'next/link'
import { Avatar } from '@/components/ui/avatar'
import { Card } from '@/components/ui/card'
import { authorPath } from '@/lib/routes'
import { formatCompactNumber } from '@/utils/format'
import type { Author } from '@/types'

interface AuthorCardProps {
  author: Author
  compact?: boolean
}

export function AuthorCard({ author, compact = false }: AuthorCardProps) {
  return (
    <Card className="p-5 transition-colors hover:border-primary/30">
      <div className="flex items-start gap-3.5">
        <Link href={authorPath(author.username)} className="shrink-0">
          <Avatar
            name={author.name}
            src={author.avatarUrl}
            color={author.avatarColor}
            size={compact ? 'md' : 'lg'}
          />
        </Link>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div>
            <Link
              href={authorPath(author.username)}
              className="font-semibold text-foreground transition-colors hover:text-primary"
            >
              {author.name}
            </Link>
            <p className="text-xs text-muted-foreground">
              @{author.username} · {author.role}
            </p>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground line-clamp-2">
            {author.bio}
          </p>
          {!compact && (
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground tabular-nums">
              <span>
                <strong className="font-semibold text-foreground">
                  {formatCompactNumber(author.followersCount)}
                </strong>{' '}
                followers
              </span>
              <span>
                <strong className="font-semibold text-foreground">{author.articlesCount}</strong>{' '}
                articles
              </span>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
