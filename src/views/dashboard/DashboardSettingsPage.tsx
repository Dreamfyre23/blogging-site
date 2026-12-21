'use client'

import { Loader2 } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuthStatusAlert } from '@/features/auth/components/AuthStatusAlert'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { NotificationPreferencesCard } from '@/features/engagement/components/NotificationPreferencesCard'
import { ProfileForm } from '@/features/users/components/ProfileForm'
import { formatDate } from '@/utils/format'

export function DashboardSettingsPage() {
  const { user, profile, isProfileLoading, refreshProfile } = useAuth()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your public author profile and review your account details."
      />

      {isProfileLoading && !profile ? (
        <Card className="p-8">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            Loading your profile...
          </div>
        </Card>
      ) : profile ? (
        <ProfileForm
          key={`${profile.id}:${profile.updated_at}`}
          profile={profile}
          onSaved={refreshProfile}
        />
      ) : (
        <AuthStatusAlert
          variant="error"
          message="We could not load your profile record yet. Refresh the page or sign out and back in."
        />
      )}

      {user && (
        <>
          <NotificationPreferencesCard />

          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
              <CardDescription>Private authentication details (never shown publicly).</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Email address
                </p>
                <p className="mt-1 font-medium text-foreground">{user.email}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Account created
                </p>
                <p className="mt-1 font-medium text-foreground">
                  {user.created_at ? formatDate(user.created_at) : '—'}
                </p>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
