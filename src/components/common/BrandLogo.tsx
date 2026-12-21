import { PenLine } from 'lucide-react'
import Link from 'next/link'
import { APP_CONFIG } from '@/config/app'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  to?: string
  compact?: boolean
  className?: string
}

export function BrandLogo({ to = '/', compact = false, className }: BrandLogoProps) {
  return (
    <Link
      href={to}
      className={cn(
        'inline-flex items-center gap-2.5 font-semibold tracking-tight text-foreground transition-opacity hover:opacity-85',
        className,
      )}
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
        <PenLine className="h-4 w-4" aria-hidden="true" />
      </span>
      {!compact && <span className="text-[15px] leading-none">{APP_CONFIG.name}</span>}
    </Link>
  )
}
