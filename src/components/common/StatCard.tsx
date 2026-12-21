import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string | number
  icon: LucideIcon
  trend?: string
  trendPositive?: boolean
  className?: string
}

export function StatCard({
  label,
  value,
  icon: Icon,
  trend,
  trendPositive = true,
  className,
}: StatCardProps) {
  return (
    <Card className={cn('p-5 transition-colors hover:border-border/80', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">{value}</p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      {trend && (
        <p
          className={cn(
            'mt-3 text-xs font-medium',
            trendPositive ? 'text-success' : 'text-destructive',
          )}
        >
          {trend}
        </p>
      )}
    </Card>
  )
}
