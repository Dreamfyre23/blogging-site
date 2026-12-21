const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{1,28}[a-z0-9])$/
const HTTP_URL_PATTERN = /^https?:\/\/.+/i

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase()
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim()
  if (!trimmed) return 'Email address is required.'
  if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address.'
  return null
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) return 'Display name is required.'
  if (trimmed.length > 100) return 'Display name must be 100 characters or fewer.'
  return null
}

export function validateUsername(username: string): string | null {
  const normalized = normalizeUsername(username)
  if (!normalized) return 'Username is required.'
  if (normalized.length < 3 || normalized.length > 30) {
    return 'Username must be between 3 and 30 characters.'
  }
  if (!USERNAME_PATTERN.test(normalized)) {
    return 'Use lowercase letters, numbers, hyphens, or underscores. Must start and end with a letter or number.'
  }
  return null
}

export interface PasswordRequirements {
  minLength: boolean
  hasUpper: boolean
  hasLower: boolean
  hasNumber: boolean
}

export function checkPasswordRequirements(password: string): PasswordRequirements {
  return {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
  }
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required.'
  const reqs = checkPasswordRequirements(password)
  if (!reqs.minLength || !reqs.hasUpper || !reqs.hasLower || !reqs.hasNumber) {
    return 'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
  }
  return null
}

export function validatePasswordConfirmation(password: string, confirmPassword: string): string | null {
  if (!confirmPassword) return 'Please confirm your password.'
  if (password !== confirmPassword) return 'Passwords do not match.'
  return null
}

export function validateOptionalUrl(url: string, label: string): string | null {
  const trimmed = url.trim()
  if (!trimmed) return null
  if (!HTTP_URL_PATTERN.test(trimmed)) {
    return `${label} must start with http:// or https://.`
  }
  try {
    new URL(trimmed)
    return null
  } catch {
    return `Enter a valid ${label.toLowerCase()}.`
  }
}

export function validateBio(bio: string): string | null {
  if (bio.length > 500) return 'Bio must be 500 characters or fewer.'
  return null
}
