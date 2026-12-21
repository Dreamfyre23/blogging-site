import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  return dispatchApiAction(request, 'notifications.mark_all_read', {})
}
