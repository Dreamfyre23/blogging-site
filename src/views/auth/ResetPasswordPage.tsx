'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { AuthFormCard } from '@/features/auth/components/AuthFormCard'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { updateUserPassword } from '@/features/auth/services/authService'
import { validatePassword, validatePasswordConfirmation } from '@/features/auth/utils/validation'
import { ROUTES } from '@/lib/routes'
import { supabase } from '@/lib/supabase'

export function ResetPasswordPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { isAuthenticated, isLoading, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [exchangingCode, setExchangingCode] = useState(Boolean(searchParams.get('code')))
  const [exchangeError, setExchangeError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmPassword?: string }>({})

  const urlError = searchParams.get('error')
  const urlErrorMessage =
    urlError === 'recovery_link_expired' || urlError === 'recovery_missing_code'
      ? 'This password reset link is invalid or has expired. Please request a new password reset link.'
      : searchParams.get('error_description')

  useEffect(() => {
    const code = searchParams.get('code')
    if (!code || !supabase) return

    let cancelled = false
    supabase.auth
      .exchangeCodeForSession(code)
      .then(({ error: codeErr }) => {
        if (cancelled) return
        if (codeErr) {
          setExchangeError(
            'This password reset link is invalid or has expired. Please request a new password reset link.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) setExchangingCode(false)
      })

    return () => {
      cancelled = true
    }
  }, [searchParams])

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
    if (result.error) {
      setSubmitting(false)
      setError(result.error)
      return
    }

    await signOut()
    setSubmitting(false)

    router.replace(
      `${ROUTES.login}?message=${encodeURIComponent('Your password has been updated. Sign in with your new password.')}`,
    )
  }

  const displayError = exchangeError || urlErrorMessage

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
      {isLoading || exchangingCode ? (
        <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          Verifying recovery session...
        </div>
      ) : displayError && !isAuthenticated ? (
        <AuthStatusAlert variant="error" message={displayError} />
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
