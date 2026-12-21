import { PublicHeader } from '@/components/navigation/PublicHeader'
import { PublicFooter } from '@/components/navigation/PublicFooter'

export function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  )
}
