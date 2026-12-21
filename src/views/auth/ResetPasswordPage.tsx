'use client'

import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { AuthFormCard } from '@/features/auth/components/AuthFormCard'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { updateUserPassword } from '@/features/auth/services/authService'
import { validatePassword, validatePasswordConfirmation } from '@/features/auth/utils/validation'
import { ROUTES } from '@/lib/routes'

export function ResetPasswordPage() {
  const router = useRouter()
  const { isAuthenticated, isLoading } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmPassword?: string }>({})

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const errors = {
      password: validatePassword(password) ?? undefined,
      confirmPassword: validatePasswordConfirmation(password, confirmPassword) ?? undefined,
    }
    setFieldErrors(errors)
    if (errors.password || errors.confirmPassword) return

    setSubmitting(true)
    const result = await updateUserPassword(password)
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }

    router.replace(
      `${ROUTES.login}?message=${encodeURIComponent('Your password has been updated. You can continue signing in.')}`,
    )
  }

  return (
    <AuthFormCard
      title="Set a new password"
      description="Choose a strong password for your account."
      footer={
        <>
          Need a new link?{' '}
          <Link href={ROUTES.forgotPassword} className="font-medium text-primary hover:underline">
            Request password reset
          </Link>
        </>
      }
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          Verifying recovery session...
        </div>
      ) : !isAuthenticated ? (
        <AuthStatusAlert
          variant="info"
          message="Open the password reset link from your email to verify your recovery session before setting a new password."
        />
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {error && <AuthStatusAlert variant="error" message={error} />}

          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="text-sm font-medium text-foreground">
              New password
            </label>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 chars, upper, lower & number"
            />
            {fieldErrors.password && (
              <p className="text-xs text-destructive">{fieldErrors.password}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reset-confirm-password" className="text-sm font-medium text-foreground">
              Confirm new password
            </label>
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
            />
            {fieldErrors.confirmPassword && (
              <p className="text-xs text-destructive">{fieldErrors.confirmPassword}</p>
            )}
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Update password
          </Button>
        </form>
      )}
    </AuthFormCard>
  )
}
