'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, Loader2, LogOut, Mail, Trash2, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { validateEmail } from '@/features/auth/utils/validation'
import { PublicationNavHeader } from '@/features/publications/components/PublicationNavHeader'
import {
  getPublicationForMember,
  getPublicationMembers,
  removePublicationMember,
  updateMemberRole,
} from '@/features/publications/services/publicationService'
import {
  canManageMembers,
  canModifyMember,
  getAssignableRoles,
  ROLE_META,
} from '@/features/publications/utils/validation'
import { authorPath, ROUTES } from '@/lib/routes'
import { formatDate } from '@/utils/format'
import type { PublicationMemberWithProfile, PublicationWithRole } from '@/features/publications/types'
import type { PublicationRole } from '@/types/database.types'

interface LoadState {
  key: string | null
  item: PublicationWithRole | null
  members: PublicationMemberWithProfile[]
  notFound: boolean
  error: string | null
}

export function DashboardPublicationMembersPage() {
  const params = useParams<{ publicationId: string }>()
  const publicationId = params?.publicationId ?? ''
  const router = useRouter()
  const { user } = useAuth()
  const [state, setState] = useState<LoadState>({
    key: null,
    item: null,
    members: [],
    notFound: false,
    error: null,
  })
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [memberToRemove, setMemberToRemove] = useState<PublicationMemberWithProfile | null>(null)
  const [removing, setRemoving] = useState(false)

  // Invite placeholder form state
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<Exclude<PublicationRole, 'owner'>>('contributor')
  const [inviteNotice, setInviteNotice] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)

  const currentKey = user ? `${user.id}:${publicationId}` : null

  useEffect(() => {
    if (!user || !publicationId) return
    let active = true

    async function load() {
      const res = await getPublicationForMember(publicationId, user!.id)
      if (!active) return

      if (res.error || res.notFound || !res.item) {
        setState({
          key: `${user!.id}:${publicationId}`,
          item: null,
          members: [],
          notFound: Boolean(res.notFound),
          error: res.error ?? null,
        })
        return
      }

      const membersRes = await getPublicationMembers(publicationId)
      if (!active) return

      setState({
        key: `${user!.id}:${publicationId}`,
        item: res.item,
        members: membersRes.members,
        notFound: false,
        error: membersRes.error ?? null,
      })
    }

    void load()
    return () => {
      active = false
    }
  }, [publicationId, user])

  async function handleRoleChange(
    member: PublicationMemberWithProfile,
    newRole: Exclude<PublicationRole, 'owner'>,
  ) {
    setActionError(null)
    setActionSuccess(null)
    setUpdatingId(member.id)

    const result = await updateMemberRole(member.id, newRole)
    setUpdatingId(null)

    if (result.error) {
      setActionError(result.error)
      return
    }

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === member.id ? { ...m, role: newRole } : m)),
    }))
    setActionSuccess(`Updated ${member.profile.display_name}'s role to ${ROLE_META[newRole].label}.`)
  }

  async function handleConfirmRemove() {
    if (!memberToRemove || !user) return
    setRemoving(true)
    setActionError(null)
    setActionSuccess(null)

    const target = memberToRemove
    const result = await removePublicationMember(target.id)
    setRemoving(false)
    setMemberToRemove(null)

    if (result.error) {
      setActionError(result.error)
      return
    }

    if (target.userId === user.id) {
      router.replace(ROUTES.dashboardPublications)
      return
    }

    setState((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== target.id),
    }))
    setActionSuccess(`Removed ${target.profile.display_name} from the publication.`)
  }

  function handleInviteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setInviteNotice(null)
    setInviteError(null)

    const err = validateEmail(inviteEmail)
    if (err) {
      setInviteError(err)
      return
    }

    setInviteNotice(
      `Invitation UI prepared for ${inviteEmail.trim().toLowerCase()} as ${ROLE_META[inviteRole].label}. Secure server-side email invitations (hashed tokens table + Supabase Edge Function) will be connected next — no insecure client-side user lookup was performed.`,
    )
    setInviteEmail('')
  }

  if (currentKey && state.key !== currentKey) {
    return (
      <Card className="p-10">
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Loading team members...
        </div>
      </Card>
    )
  }

  if (state.notFound || !state.item) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Publication not found"
        description={state.error ?? 'You do not have access to this publication.'}
        action={
          <Link href={ROUTES.dashboardPublications} className={buttonVariants({ variant: 'outline' })}>
            Back to publications
          </Link>
        }
      />
    )
  }

  const { publication, role: actorRole } = state.item
  const canManage = canManageMembers(actorRole)
  const assignableRoles = getAssignableRoles(actorRole)

  return (
    <div className="space-y-6">
      <PublicationNavHeader publication={publication} role={actorRole} />

      {actionError && <AuthStatusAlert variant="error" message={actionError} />}
      {actionSuccess && <AuthStatusAlert variant="success" message={actionSuccess} />}

      {/* Invite by email (prepared UI; secure backend required) */}
      {canManage && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle>Invite member by email</CardTitle>
            </div>
            <CardDescription>
              Prepare an invitation with a least-privilege role. Requires a backend Edge Function and invitation token table before emails are sent.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {inviteError && <AuthStatusAlert variant="error" message={inviteError} />}
            {inviteNotice && <AuthStatusAlert variant="info" message={inviteNotice} />}

            <form
              onSubmit={handleInviteSubmit}
              noValidate
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <label htmlFor="invite-email" className="text-xs font-medium text-foreground">
                  Email address
                </label>
                <Input
                  id="invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@example.com"
                />
              </div>

              <div className="w-full space-y-1.5 sm:w-44">
                <label htmlFor="invite-role" className="text-xs font-medium text-foreground">
                  Role
                </label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Exclude<PublicationRole, 'owner'>)}
                  className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>

              <Button type="submit" className="shrink-0">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Send invite
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Members list */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Team members ({state.members.length})</CardTitle>
          <CardDescription>
            Permissions are enforced by database RLS. Owners cannot be removed or demoted directly.
          </CardDescription>
        </CardHeader>
        <div className="divide-y divide-border border-t border-border">
          {state.members.map((member) => {
            const roleInfo = ROLE_META[member.role]
            const isSelf = member.userId === user?.id
            const canEditThisMember = canModifyMember(actorRole, member.role)
            const canLeave = isSelf && member.role !== 'owner'

            return (
              <div
                key={member.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Link href={authorPath(member.profile.username)} className="shrink-0">
                    <Avatar
                      name={member.profile.display_name}
                      src={member.profile.avatar_url ?? undefined}
                      size="md"
                    />
                  </Link>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={authorPath(member.profile.username)}
                        className="truncate text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {member.profile.display_name}
                      </Link>
                      {isSelf && <Badge variant="outline">You</Badge>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      @{member.profile.username} · Joined {formatDate(member.joinedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEditThisMember ? (
                    <select
                      aria-label={`Role for ${member.profile.display_name}`}
                      disabled={updatingId === member.id}
                      value={member.role}
                      onChange={(e) =>
                        void handleRoleChange(
                          member,
                          e.target.value as Exclude<PublicationRole, 'owner'>,
                        )
                      }
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Badge variant={roleInfo.badgeVariant}>{roleInfo.label}</Badge>
                  )}

                  {canEditThisMember && !isSelf && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title={`Remove ${member.profile.display_name}`}
                      aria-label={`Remove ${member.profile.display_name}`}
                      onClick={() => setMemberToRemove(member)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  )}

                  {canLeave && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setMemberToRemove(member)}
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Leave
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        title={
          memberToRemove?.userId === user?.id
            ? `Leave "${publication.name}"?`
            : `Remove ${memberToRemove?.profile.display_name ?? 'member'}?`
        }
        description={
          memberToRemove?.userId === user?.id
            ? 'You will lose access to this publication dashboard until invited again.'
            : 'They will immediately lose their publication role and dashboard access.'
        }
        confirmLabel={memberToRemove?.userId === user?.id ? 'Leave publication' : 'Remove member'}
        destructive
        loading={removing}
        onConfirm={() => void handleConfirmRemove()}
        onCancel={() => setMemberToRemove(null)}
      />
    </div>
  )
}
