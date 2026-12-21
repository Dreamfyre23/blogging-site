'use client'

import { useState, type FormEvent } from 'react'
import { Check, Loader2, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthFormCard } from '@/features/auth/components/AuthFormCard'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { OAuthButtons } from '@/features/auth/components/OAuthButtons'
import { PasswordInput } from '@/features/auth/components/PasswordInput'
import { signUpWithEmail } from '@/features/auth/services/authService'
import {
  checkPasswordRequirements,
  normalizeUsername,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
  validateUsername,
} from '@/features/auth/utils/validation'
import { ROUTES } from '@/lib/routes'

interface FieldErrors {
  displayName?: string
  username?: string
  email?: string
  password?: string
  confirmPassword?: string
}

function RequirementItem({ met, label }: { met: boolean; label: string }) {
  return (
    <li className={met ? 'flex items-center gap-1.5 text-success' : 'flex items-center gap-1.5 text-muted-foreground'}>
      {met ? (
        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <X className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
      )}
      <span>{label}</span>
    </li>
  )
}

export function SignupPage() {
  const router = useRouter()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const requirements = checkPasswordRequirements(password)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const errors: FieldErrors = {
      displayName: validateDisplayName(displayName) ?? undefined,
      username: validateUsername(username) ?? undefined,
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
      confirmPassword: validatePasswordConfirmation(password, confirmPassword) ?? undefined,
    }
    setFieldErrors(errors)

    if (Object.values(errors).some(Boolean)) return

    setSubmitting(true)
    const result = await signUpWithEmail({
      displayName,
      username: normalizeUsername(username),
      email,
      password,
    })
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }

    if (result.needsEmailVerification) {
      setVerificationEmail(email.trim().toLowerCase())
      return
    }

    router.replace(ROUTES.dashboard)
    router.refresh()
  }

  return (
    <AuthFormCard
      title="Create your account"
      description="Join the community, publish articles, and launch your own publication."
      footer={
        <>
          Already have an account?{' '}
          <Link href={ROUTES.login} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {verificationEmail ? (
        <div className="space-y-4">
          <AuthStatusAlert
            variant="success"
            message={`Account created! We sent a verification link to ${verificationEmail}. Confirm your email address before signing in.`}
          />
          <Link href={ROUTES.login} className="block">
            <Button variant="outline" className="w-full">
              Go to sign in
            </Button>
          </Link>
        </div>
      ) : (
        <>
          {error && <AuthStatusAlert variant="error" message={error} />}

          <OAuthButtons disabled={submitting} onError={(msg) => setError(msg)} />

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="signup-name" className="text-sm font-medium text-foreground">
                Display name
              </label>
              <Input
                id="signup-name"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Maya Lin"
                aria-invalid={Boolean(fieldErrors.displayName)}
              />
              {fieldErrors.displayName && (
                <p className="text-xs text-destructive">{fieldErrors.displayName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-username" className="text-sm font-medium text-foreground">
                Username
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  @
                </span>
                <Input
                  id="signup-username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="mayalin"
                  className="pl-7"
                  aria-invalid={Boolean(fieldErrors.username)}
                />
              </div>
              {fieldErrors.username ? (
                <p className="text-xs text-destructive">{fieldErrors.username}</p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  3–30 lowercase letters, numbers, hyphens, or underscores.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-email" className="text-sm font-medium text-foreground">
                Email address
              </label>
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-invalid={Boolean(fieldErrors.email)}
              />
              {fieldErrors.email && (
                <p className="text-xs text-destructive">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-password" className="text-sm font-medium text-foreground">
                Password
              </label>
              <PasswordInput
                id="signup-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                aria-invalid={Boolean(fieldErrors.password)}
              />
              <ul className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 text-[11px]">
                <RequirementItem met={requirements.minLength} label="8+ characters" />
                <RequirementItem met={requirements.hasUpper} label="Uppercase letter" />
                <RequirementItem met={requirements.hasLower} label="Lowercase letter" />
                <RequirementItem met={requirements.hasNumber} label="One number" />
              </ul>
              {fieldErrors.password && (
                <p className="text-xs text-destructive">{fieldErrors.password}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-confirm-password" className="text-sm font-medium text-foreground">
                Confirm password
              </label>
              <PasswordInput
                id="signup-confirm-password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
              />
              {fieldErrors.confirmPassword && (
                <p className="text-xs text-destructive">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Create account
            </Button>
          </form>
        </>
      )}
    </AuthFormCard>
  )
}
