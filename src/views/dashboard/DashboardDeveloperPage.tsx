'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { ExternalLink, KeyRound } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs } from '@/components/ui/tabs'
import { DeveloperDocsTab } from '@/features/developer/components/DeveloperDocsTab'
import { DeveloperOverviewTab } from '@/features/developer/components/DeveloperOverviewTab'
import { DeveloperPlaygroundTab } from '@/features/developer/components/DeveloperPlaygroundTab'
import { DeveloperTokensTab } from '@/features/developer/components/DeveloperTokensTab'
import { DeveloperUsageTab } from '@/features/developer/components/DeveloperUsageTab'
import {
  getApiUsageSummary,
  listApiTokens,
} from '@/features/developer/services/developerService'
import type { ApiTokenMetadata, ApiUsageSummary } from '@/features/developer/types'

type DeveloperTab = 'overview' | 'tokens' | 'docs' | 'usage' | 'playground'

const EMPTY_USAGE: ApiUsageSummary = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  rateLimitEvents: 0,
  recentLogs: [],
}

const noopSubscribe = () => () => {}

export function DashboardDeveloperPage() {
  const [activeTab, setActiveTab] = useState<DeveloperTab>('overview')
  const [tokens, setTokens] = useState<ApiTokenMetadata[]>([])
  const [tokensLoading, setTokensLoading] = useState(false)
  const [usage, setUsage] = useState<ApiUsageSummary>(EMPTY_USAGE)
  const [usageLoading, setUsageLoading] = useState(false)
  const baseUrl = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => 'https://your-domain.example',
  )

  const loadTokens = useCallback(async () => {
    setTokensLoading(true)
    const res = await listApiTokens()
    setTokens(res.tokens)
    setTokensLoading(false)
  }, [])

  const loadUsage = useCallback(async () => {
    setUsageLoading(true)
    const res = await getApiUsageSummary()
    setUsage(res.usage)
    setUsageLoading(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([listApiTokens(), getApiUsageSummary()]).then(([tRes, uRes]) => {
      if (cancelled) return
      setTokens(tRes.tokens)
      setUsage(uRes.usage)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const activeTokenCount = tokens.filter((t) => !t.revoked_at).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Developer / API"
        description="Manage personal access tokens, explore REST API v1 documentation, monitor usage, and test endpoints."
        action={
          <div className="flex items-center gap-2">
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              OpenAPI
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Button onClick={() => setActiveTab('tokens')}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              API tokens
            </Button>
          </div>
        }
      />

      <Tabs<DeveloperTab>
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'tokens', label: 'API Tokens', count: activeTokenCount },
          { value: 'docs', label: 'Documentation' },
          { value: 'usage', label: 'API Usage', count: usage.totalRequests },
          { value: 'playground', label: 'Playground' },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === 'overview' && (
        <DeveloperOverviewTab baseUrl={baseUrl} onNavigateTab={setActiveTab} />
      )}
      {activeTab === 'tokens' && (
        <DeveloperTokensTab tokens={tokens} loading={tokensLoading} onRefresh={loadTokens} />
      )}
      {activeTab === 'docs' && <DeveloperDocsTab baseUrl={baseUrl} />}
      {activeTab === 'usage' && (
        <DeveloperUsageTab usage={usage} loading={usageLoading} onRefresh={loadUsage} />
      )}
      {activeTab === 'playground' && (
        <DeveloperPlaygroundTab onRequestComplete={() => void loadUsage()} />
      )}
    </div>
  )
}
