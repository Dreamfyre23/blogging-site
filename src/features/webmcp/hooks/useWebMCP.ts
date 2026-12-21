'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  getBrowserModelContext,
  type WebMCPToolDefinition,
} from '@/features/webmcp/types'

const noopSubscribe = () => () => {}

/**
 * Registers WebMCP tools using the current browser-native API
 * (`document.modelContext.registerTool`) with `AbortSignal` cleanup and
 * `document.modelContext.waitForToolsUntil()` when supported.
 */
export function useWebMCP(
  enabled: boolean,
  getTools: () => WebMCPToolDefinition[],
  dependencyKey: string | null,
) {
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => Boolean(getBrowserModelContext()),
    () => false,
  )

  const [state, setState] = useState<{
    registered: boolean
    registering: boolean
    registeredTools: string[]
    error: string | null
  }>({
    registered: false,
    registering: false,
    registeredTools: [],
    error: null,
  })

  useEffect(() => {
    if (!enabled || !dependencyKey) {
      return
    }

    const modelContext = getBrowserModelContext()
    if (!modelContext) {
      return
    }

    const tools = getTools()
    if (tools.length === 0) {
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    const registrationPromise = (async () => {
      const names: string[] = []
      try {
        for (const tool of tools) {
          if (signal.aborted) return
          await modelContext.registerTool(
            {
              name: tool.name,
              description: tool.description,
              inputSchema: tool.inputSchema,
              annotations: tool.annotations,
              execute: tool.execute,
            },
            { signal },
          )
          names.push(tool.name)
        }
        if (!signal.aborted) {
          setState({
            registered: true,
            registering: false,
            registeredTools: names,
            error: null,
          })
        }
      } catch {
        if (!signal.aborted) {
          setState({
            registered: false,
            registering: false,
            registeredTools: names,
            error: 'Browser rejected one or more WebMCP tool registrations.',
          })
        }
      }
    })()

    if (typeof modelContext.waitForToolsUntil === 'function') {
      try {
        modelContext.waitForToolsUntil(registrationPromise)
      } catch {
        // Older experimental builds may throw if called after settlement
      }
    }

    return () => {
      controller.abort()
      setState({
        registered: false,
        registering: false,
        registeredTools: [],
        error: null,
      })
    }
  }, [enabled, dependencyKey, getTools])

  return {
    supported,
    registered: enabled && supported && state.registered,
    registering: enabled && supported && state.registering,
    registeredTools: enabled && supported ? state.registeredTools : [],
    error: enabled && supported ? state.error : null,
  }
}
