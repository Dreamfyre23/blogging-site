import { PublicLayout } from '@/layouts/PublicLayout'
import { NotFoundPage } from '@/views/errors/NotFoundPage'

export default function NotFound() {
  return (
    <PublicLayout>
      <NotFoundPage />
    </PublicLayout>
  )
}
