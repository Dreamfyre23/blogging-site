import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AuthStatusAlertProps {
  variant: 'error' | 'success' | 'info'
  message: string
  className?: string
}

export function AuthStatusAlert({ variant, message, className }: AuthStatusAlertProps) {
  const styles =
    variant === 'error'
      ? 'border-destructive/30 bg-destructive/10 text-destructive'
      : variant === 'success'
        ? 'border-success/30 bg-success-muted text-success'
        : 'border-primary/20 bg-accent text-accent-foreground'

  const Icon =
    variant === 'error' ? AlertCircle : variant === 'success' ? CheckCircle2 : Info

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed',
        styles,
        className,
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}
