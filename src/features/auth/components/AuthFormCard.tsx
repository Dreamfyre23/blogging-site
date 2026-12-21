import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface AuthFormCardProps {
  title: string
  description: string
  children: ReactNode
  footer: ReactNode
}

export function AuthFormCard({ title, description, children, footer }: AuthFormCardProps) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="space-y-1.5 text-center pb-4">
        <CardTitle className="text-2xl font-bold tracking-tight">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {children}
        <div className="border-t border-border pt-4 text-center text-sm text-muted-foreground">
          {footer}
        </div>
      </CardContent>
    </Card>
  )
}
