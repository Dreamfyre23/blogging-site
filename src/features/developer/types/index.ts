import type { ApiScope } from '@/types/database.types'

export interface ApiTokenMetadata {
  id: string
  user_id: string
  name: string
  token_prefix: string
  scopes: ApiScope[]
  expires_at: string | null
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface ApiRequestLogRecord {
  id: string
  request_id: string
  token_id: string | null
  method: string
  path: string
  action: string
  status_code: number
  error_code: string | null
  rate_limited: boolean
  client_id: string | null
  duration_ms: number | null
  created_at: string
}

export interface ApiUsageSummary {
  totalRequests: number
  successfulRequests: number
  failedRequests: number
  rateLimitEvents: number
  recentLogs: ApiRequestLogRecord[]
}
