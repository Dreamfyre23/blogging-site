import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { BrandLogo } from '@/components/common/BrandLogo'
import { ROUTES } from '@/lib/routes'

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo />
        <Link
          href={ROUTES.home}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  )
}
