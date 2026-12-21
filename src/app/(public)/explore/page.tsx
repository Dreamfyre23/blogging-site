import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ExplorePage } from '@/views/public/ExplorePage'
import { LoadingState } from '@/components/common/LoadingState'
import { absoluteUrl } from '@/lib/site'

export const metadata: Metadata = {
  title: 'Explore',
  description: 'Discover articles, topics, and independent publications from across the community.',
  alternates: { canonical: absoluteUrl('/explore') },
}

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8"><LoadingState /></div>}>
      <ExplorePage />
    </Suspense>
  )
}
