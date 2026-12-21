'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createArticleDraft,
  updateArticleDraft,
  type SaveDraftPayload,
} from '@/features/editor/services/articleEditorService'
import type { SaveStatus } from '@/features/editor/types'

interface UseAutosaveOptions {
  articleId: string | null
  payload: SaveDraftPayload
  enabled: boolean
  isDirty: boolean
  debounceMs?: number
  onCreated?: (id: string, slug: string, updatedAt: string) => void
  onSaved?: (updatedAt: string) => void
}

export function useAutosave({
  articleId,
  payload,
  enabled,
  isDirty,
  debounceMs = 2000,
  onCreated,
  onSaved,
}: UseAutosaveOptions) {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)

  const currentIdRef = useRef<string | null>(articleId)
  const latestPayloadRef = useRef<SaveDraftPayload>(payload)
  const serializedSavedRef = useRef<string | null>(null)
  const sequenceRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef(false)
  const pendingSaveRef = useRef(false)

  useEffect(() => {
    currentIdRef.current = articleId
  }, [articleId])

  useEffect(() => {
    latestPayloadRef.current = payload
  }, [payload])

  const performSave = useCallback(async () => {
    if (!enabled) return

    if (inFlightRef.current) {
      pendingSaveRef.current = true
      return
    }

    inFlightRef.current = true

    try {
      while (true) {
        pendingSaveRef.current = false
        const snapshot = latestPayloadRef.current
        const serialized = JSON.stringify(snapshot)

        const hasContent =
          snapshot.title.trim().length > 0 ||
          snapshot.excerpt.trim().length > 0 ||
          Boolean(snapshot.coverImageUrl) ||
          (Array.isArray(snapshot.content.content) &&
            snapshot.content.content.some(
              (node) =>
                node.type !== 'paragraph' ||
                (Array.isArray(node.content) && node.content.length > 0),
            ))

        if (!currentIdRef.current && !hasContent) break
        if (serializedSavedRef.current === serialized) {
          setStatus('saved')
          break
        }

        const reqSeq = ++sequenceRef.current
        setStatus('saving')
        setError(null)
        setWarning(null)

        if (!currentIdRef.current) {
          const result = await createArticleDraft(snapshot)

          if (result.error || !result.id) {
            if (reqSeq === sequenceRef.current) {
              setStatus('error')
              setError(result.error ?? 'Failed to save draft.')
            }
            break
          }

          const savedAt = result.updatedAt ?? new Date().toISOString()
          currentIdRef.current = result.id
          serializedSavedRef.current = serialized
          setLastSavedAt(savedAt)
          setWarning(result.warning ?? null)
          setStatus('saved')
          onCreated?.(result.id, result.slug ?? snapshot.slug, savedAt)
        } else {
          const result = await updateArticleDraft(currentIdRef.current, snapshot)

          if (result.error) {
            if (reqSeq === sequenceRef.current) {
              setStatus('error')
              setError(result.error)
            }
            break
          }

          const savedAt = result.updatedAt ?? new Date().toISOString()
          serializedSavedRef.current = serialized
          setLastSavedAt(savedAt)
          setWarning(result.warning ?? null)

          if (JSON.stringify(latestPayloadRef.current) === serialized) {
            setStatus('saved')
          } else {
            setStatus('unsaved')
          }
          onSaved?.(savedAt)
        }

        if (!pendingSaveRef.current) break
      }
    } finally {
      inFlightRef.current = false
    }
  }, [enabled, onCreated, onSaved])

  // Debounced autosave effect
  useEffect(() => {
    if (!enabled || !isDirty) return

    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
    }

    timerRef.current = window.setTimeout(() => {
      void performSave()
    }, debounceMs)

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [debounceMs, enabled, isDirty, payload, performSave])

  // Warn before closing/reloading tab with unsaved changes
  useEffect(() => {
    const hasUnsaved = isDirty || status === 'saving' || status === 'error'
    if (!hasUnsaved) return

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty, status])

  const saveNow = useCallback(async () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    await performSave()
  }, [performSave])

  const effectiveStatus: SaveStatus =
    status === 'saving' || status === 'error' ? status : isDirty ? 'unsaved' : status

  return {
    status: effectiveStatus,
    error,
    warning,
    lastSavedAt,
    saveNow,
  }
}
