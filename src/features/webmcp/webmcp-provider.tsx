'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useWebMCP } from '@/features/webmcp/hooks/useWebMCP'
import { buildAllWebMCPTools, WEBMCP_TOOL_CATALOG } from '@/features/webmcp/catalog'
import type {
  WebMCPConfirmationRequest,
  WebMCPStatus,
  WebMCPToolCategory,
} from '@/features/webmcp/types'

const ALL_CATEGORIES: WebMCPToolCategory[] = Array.from(
  new Set(WEBMCP_TOOL_CATALOG.map((t) => t.category)),
)

const DEFAULT_STATUS: WebMCPStatus = {
  supported: false,
  isAuthenticated: false,
  registered: false,
  registering: false,
  toolCount: 0,
  categories: [],
  registeredTools: [],
  interactionDetected: false,
  lastInteractionAt: null,
  lastToolName: null,
  error: null,
}

const WebMCPContext = createContext<WebMCPStatus>(DEFAULT_STATUS)

export function useWebMCPStatus(): WebMCPStatus {
  return useContext(WebMCPContext)
}

export function WebMCPProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth()
  const [interaction, setInteraction] = useState<{
    detected: boolean
    lastAt: string | null
    lastTool: string | null
  }>({ detected: false, lastAt: null, lastTool: null })

  const [dialogReq, setDialogReq] = useState<WebMCPConfirmationRequest | null>(null)
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null)

  const settleDialog = useCallback((confirmed: boolean) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setDialogReq(null)
    if (resolve) resolve(confirmed)
  }, [])

  const confirm = useCallback(
    (req: WebMCPConfirmationRequest) =>
      new Promise<boolean>((resolve) => {
        if (resolverRef.current) {
          resolverRef.current(false)
        }
        resolverRef.current = resolve
        setDialogReq(req)

        if (req.signal) {
          if (req.signal.aborted) {
            resolverRef.current = null
            setDialogReq(null)
            resolve(false)
            return
          }
          req.signal.addEventListener(
            'abort',
            () => {
              if (resolverRef.current === resolve) {
                resolverRef.current = null
                setDialogReq(null)
                resolve(false)
              }
            },
            { once: true },
          )
        }
      }),
    [],
  )

  const onToolInvoked = useCallback((toolName: string) => {
    setInteraction({
      detected: true,
      lastAt: new Date().toISOString(),
      lastTool: toolName,
    })
  }, [])

  const activeUserId = !isLoading && isAuthenticated && user ? user.id : null

  const getTools = useCallback(() => {
    if (!activeUserId) return []
    return buildAllWebMCPTools({
      userId: activeUserId,
      confirm,
      onToolInvoked,
    })
  }, [activeUserId, confirm, onToolInvoked])

  const hookState = useWebMCP(Boolean(activeUserId), getTools, activeUserId)

  const status = useMemo<WebMCPStatus>(
    () => ({
      supported: hookState.supported,
      isAuthenticated: Boolean(activeUserId),
      registered: hookState.registered,
      registering: hookState.registering,
      toolCount: hookState.registered
        ? hookState.registeredTools.length
        : activeUserId
          ? WEBMCP_TOOL_CATALOG.length
          : 0,
      categories: activeUserId ? ALL_CATEGORIES : [],
      registeredTools: hookState.registeredTools,
      interactionDetected: interaction.detected,
      lastInteractionAt: interaction.lastAt,
      lastToolName: interaction.lastTool,
      error: hookState.error,
    }),
    [activeUserId, hookState, interaction],
  )

  return (
    <WebMCPContext.Provider value={status}>
      {children}
      <ConfirmDialog
        open={Boolean(dialogReq)}
        title={dialogReq?.title ?? 'Confirm action'}
        description={dialogReq?.description ?? ''}
        confirmLabel={dialogReq?.confirmLabel ?? 'Confirm'}
        destructive={dialogReq?.destructive}
        onConfirm={() => settleDialog(true)}
        onCancel={() => settleDialog(false)}
      />
    </WebMCPContext.Provider>
  )
}
