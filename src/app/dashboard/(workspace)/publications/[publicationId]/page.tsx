import { Suspense } from 'react'
import { DashboardPublicationDetailPage } from '@/views/dashboard/DashboardPublicationDetailPage'

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DashboardPublicationDetailPage />
    </Suspense>
  )
}
