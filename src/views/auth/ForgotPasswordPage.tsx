'use client'

import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthFormCard } from '@/features/auth/components/AuthFormCard'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { requestPasswordReset } from '@/features/auth/services/authService'
import { validateEmail } from '@/features/auth/utils/validation'
import { ROUTES } from '@/lib/routes'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const emailError = validateEmail(email)
    if (emailError) {
      setError(emailError)
      return
    }

    setSubmitting(true)
    const result = await requestPasswordReset(email)
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }

    setSent(true)
  }

  return (
    <AuthFormCard
      title="Forgot your password?"
      description="Enter your email address and we will send you a password reset link."
      footer={
        <>
          Remembered your password?{' '}
          <Link href={ROUTES.login} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <AuthStatusAlert
          variant="success"
          message="If an account exists for that email address, a password recovery link has been sent. Please check your inbox."
        />
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {error && <AuthStatusAlert variant="error" message={error} />}
          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="text-sm font-medium text-foreground">
              Email address
            </label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Send reset link
          </Button>
        </form>
      )}
    </AuthFormCard>
  )
}
