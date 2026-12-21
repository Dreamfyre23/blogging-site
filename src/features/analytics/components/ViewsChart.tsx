import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCompactNumber } from '@/utils/format'
import type { ViewsDataPoint } from '@/types'

interface ViewsChartProps {
  data: ViewsDataPoint[]
}

export function ViewsChart({ data }: ViewsChartProps) {
  const maxViews = Math.max(...data.map((point) => point.views), 1)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Article views (last 7 days)</CardTitle>
        <CardDescription>Placeholder daily read volume across published posts.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex h-56 items-end justify-between gap-2 sm:gap-4 pt-4">
          {data.map((point) => {
            const heightPercent = Math.max(Math.round((point.views / maxViews) * 100), 8)
            return (
              <div
                key={point.label}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
              >
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums opacity-80 group-hover:text-foreground">
                  {formatCompactNumber(point.views)}
                </span>
                <div className="flex w-full max-w-12 flex-1 items-end rounded-lg bg-muted/60 p-1">
                  <div
                    style={{ height: `${heightPercent}%` }}
                    className="w-full rounded-md bg-primary/80 transition-all duration-300 group-hover:bg-primary"
                  />
                </div>
                <span className="text-xs font-medium text-muted-foreground">{point.label}</span>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
