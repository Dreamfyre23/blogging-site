import type { PublicationRole } from '@/types/database.types'

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/

export function slugifyPublicationName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

export function validatePublicationName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) return 'Publication name is required.'
  if (trimmed.length > 120) return 'Publication name must be 120 characters or fewer.'
  return null
}

export function validatePublicationSlug(slug: string): string | null {
  const normalized = slug.trim().toLowerCase()
  if (!normalized) return 'URL slug is required.'
  if (normalized.length < 3 || normalized.length > 60) {
    return 'Slug must be between 3 and 60 characters.'
  }
  if (!SLUG_PATTERN.test(normalized)) {
    return 'Use lowercase letters, numbers, and hyphens only. Must start and end with a letter or number.'
  }
  return null
}

export function validatePublicationDescription(description: string): string | null {
  if (description.length > 600) {
    return 'Description must be 600 characters or fewer.'
  }
  return null
}

export const ROLE_META: Record<
  PublicationRole,
  { label: string; description: string; badgeVariant: 'solid' | 'default' | 'secondary' | 'outline' | 'warning' }
> = {
  owner: {
    label: 'Owner',
    description: 'Full publication control, settings, billing, and membership.',
    badgeVariant: 'solid',
  },
  admin: {
    label: 'Admin',
    description: 'Manage publication settings, editors/authors/contributors, and articles.',
    badgeVariant: 'default',
  },
  editor: {
    label: 'Editor',
    description: 'Manage, edit, and publish publication articles and review contributions.',
    badgeVariant: 'secondary',
  },
  author: {
    label: 'Author',
    description: 'Create, edit, and publish their own articles in this publication.',
    badgeVariant: 'outline',
  },
  contributor: {
    label: 'Contributor',
    description: 'Submit drafts for review. Cannot independently publish articles.',
    badgeVariant: 'warning',
  },
}

export function getAssignableRoles(actorRole: PublicationRole): Exclude<PublicationRole, 'owner'>[] {
  if (actorRole === 'owner') return ['admin', 'editor', 'author', 'contributor']
  if (actorRole === 'admin') return ['editor', 'author', 'contributor']
  return []
}

export function canEditPublication(role: PublicationRole): boolean {
  return role === 'owner' || role === 'admin'
}

export function canDeletePublication(role: PublicationRole): boolean {
  return role === 'owner'
}

export function canManageMembers(role: PublicationRole): boolean {
  return role === 'owner' || role === 'admin'
}

export function canModifyMember(
  actorRole: PublicationRole,
  targetRole: PublicationRole,
): boolean {
  if (targetRole === 'owner') return false
  if (actorRole === 'owner') return true
  if (actorRole === 'admin') {
    return targetRole === 'editor' || targetRole === 'author' || targetRole === 'contributor'
  }
  return false
}
