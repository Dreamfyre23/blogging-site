import { KeyRound, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatDate } from '@/utils/format'
import type { ApiTokenPlaceholder } from '@/types'

interface ApiTokenCardProps {
  token: ApiTokenPlaceholder
  onRevoke: (token: ApiTokenPlaceholder) => void
}

export function ApiTokenCard({ token, onRevoke }: ApiTokenCardProps) {
  return (
    <Card className="p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
            <h4 className="font-semibold text-foreground">{token.name}</h4>
          </div>
          <code className="inline-block rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-foreground">
            {token.prefix}
          </code>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {token.scopes.map((scope) => (
              <Badge key={scope} variant="outline" className="font-mono text-[11px]">
                {scope}
              </Badge>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Created {formatDate(token.createdAt)} · Last used {formatDate(token.lastUsedAt)}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => onRevoke(token)}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Revoke
        </Button>
      </div>
    </Card>
  )
}
