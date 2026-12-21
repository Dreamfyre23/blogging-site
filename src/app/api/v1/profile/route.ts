import type { NextRequest } from 'next/server'
import { dispatchApiAction } from '@/lib/api/handler'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  return dispatchApiAction(request, 'profile.get')
}
