'use client'

import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthFormCard } from '@/features/auth/components/AuthFormCard'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { OAuthButtons } from '@/features/auth/components/OAuthButtons'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import { signInWithEmail } from '@/features/auth/services/authService'
import { validateEmail } from '@/features/auth/utils/validation'
import { ROUTES } from '@/lib/routes'

export function LoginPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const nextParam = searchParams.get('next')
  const messageParam = searchParams.get('message')
  const redirectTo = nextParam && nextParam.startsWith('/') ? nextParam : ROUTES.dashboard

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const emailError = validateEmail(email)
    const passwordError = password ? null : 'Password is required.'
    setFieldErrors({
      email: emailError ?? undefined,
      password: passwordError ?? undefined,
    })

    if (emailError || passwordError) return

    setSubmitting(true)
    const result = await signInWithEmail({ email, password })
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }

    router.replace(redirectTo)
    router.refresh()
  }

  return (
    <AuthFormCard
      title="Welcome back"
      description="Sign in to manage your articles, drafts, and publications."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href={ROUTES.signup} className="font-medium text-primary hover:underline">
            Get started
          </Link>
        </>
      }
    >
      {messageParam && <AuthStatusAlert variant="success" message={messageParam} />}
      {error && <AuthStatusAlert variant="error" message={error} />}

      <OAuthButtons
        redirectPath={redirectTo}
        disabled={submitting}
        onError={(msg) => setError(msg)}
      />

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="text-sm font-medium text-foreground">
            Email address
          </label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-invalid={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email && <p className="text-xs text-destructive">{fieldErrors.email}</p>}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="login-password" className="text-sm font-medium text-foreground">
              Password
            </label>
            <Link
              href={ROUTES.forgotPassword}
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            aria-invalid={Boolean(fieldErrors.password)}
          />
          {fieldErrors.password && (
            <p className="text-xs text-destructive">{fieldErrors.password}</p>
          )}
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Sign in
        </Button>
      </form>
    </AuthFormCard>
  )
}
