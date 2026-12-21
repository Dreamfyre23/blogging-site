import { Compass, Home } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button-variants'
import { ROUTES } from '@/lib/routes'

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">Page not found</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        The page, author, article, or publication you are looking for does not exist or may have been moved.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={ROUTES.home} className={buttonVariants({ variant: 'default' })}>
          <Home className="h-4 w-4" aria-hidden="true" />
          Go home
        </Link>
        <Link href={ROUTES.explore} className={buttonVariants({ variant: 'outline' })}>
          <Compass className="h-4 w-4" aria-hidden="true" />
          Explore articles
        </Link>
      </div>
    </div>
  )
}
