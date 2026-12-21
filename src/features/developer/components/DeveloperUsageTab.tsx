'use client'

import { Activity, AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { StatCard } from '@/components/common/StatCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/utils/format'
import type { ApiUsageSummary } from '@/features/developer/types'

interface DeveloperUsageTabProps {
  usage: ApiUsageSummary
  loading: boolean
  onRefresh: () => void
}

export function DeveloperUsageTab({ usage, loading, onRefresh }: DeveloperUsageTabProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total requests" value={usage.totalRequests} icon={Activity} />
        <StatCard label="Successful (2xx–3xx)" value={usage.successfulRequests} icon={CheckCircle2} />
        <StatCard label="Failed (4xx–5xx)" value={usage.failedRequests} icon={AlertTriangle} />
        <StatCard label="Rate-limit events" value={usage.rateLimitEvents} icon={ShieldAlert} />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Recent API activity</CardTitle>
            <CardDescription>
              Last 25 authenticated requests recorded for your account (retained for 90 days).
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {usage.recentLogs.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No API requests yet"
              description="Once you call /api/v1 endpoints with a personal access token, activity and rate-limit events will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 pr-3 font-medium">Method</th>
                    <th className="py-2 pr-3 font-medium">Path</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Duration</th>
                    <th className="py-2 font-medium">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {usage.recentLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">
                        {formatDate(log.created_at)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {log.method}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-foreground">{log.path}</td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            log.status_code >= 500
                              ? 'warning'
                              : log.status_code === 429
                                ? 'warning'
                                : log.status_code >= 400
                                  ? 'outline'
                                  : 'success'
                          }
                          className="font-mono text-[10px]"
                        >
                          {log.status_code}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                        {log.duration_ms !== null ? `${log.duration_ms} ms` : '—'}
                      </td>
                      <td className="py-2.5 font-mono text-muted-foreground">
                        {log.rate_limited
                          ? 'RATE_LIMITED'
                          : log.error_code || log.client_id || log.action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
