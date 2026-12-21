export type WebMCPToolCategory = 'articles' | 'media' | 'publications' | 'seo'

export interface WebMCPToolAnnotations {
  readOnlyHint?: boolean
  consequentialHint?: boolean
  untrustedContentHint?: boolean
}

export interface WebMCPToolContentItem {
  type: 'text'
  text: string
}

export interface WebMCPToolResult {
  content: WebMCPToolContentItem[]
  isError?: boolean
}

export interface WebMCPExecuteContext {
  signal?: AbortSignal
}

export interface WebMCPJsonSchema {
  type: 'object'
  properties: Record<string, unknown>
  required?: string[]
  additionalProperties?: boolean
}

export interface WebMCPToolDefinition {
  name: string
  description: string
  inputSchema: WebMCPJsonSchema
  annotations?: WebMCPToolAnnotations
  category: WebMCPToolCategory
  requiredPermissions: string
  exampleInput: Record<string, unknown>
  expectedResult: string
  execute: (
    input: Record<string, unknown>,
    context?: WebMCPExecuteContext,
  ) => Promise<WebMCPToolResult>
}

export interface WebMCPRegisterOptions {
  signal?: AbortSignal
}

export interface BrowserModelContext {
  registerTool: (
    tool: Omit<
      WebMCPToolDefinition,
      'category' | 'requiredPermissions' | 'exampleInput' | 'expectedResult'
    >,
    options?: WebMCPRegisterOptions,
  ) => Promise<void> | void
  waitForToolsUntil?: (promise: Promise<unknown>) => void
}

export interface WebMCPStatus {
  supported: boolean
  isAuthenticated: boolean
  registered: boolean
  registering: boolean
  toolCount: number
  categories: WebMCPToolCategory[]
  registeredTools: string[]
  interactionDetected: boolean
  lastInteractionAt: string | null
  lastToolName: string | null
  error: string | null
}

export interface WebMCPConfirmationRequest {
  title: string
  description: string
  confirmLabel: string
  destructive?: boolean
  signal?: AbortSignal
}

export type ConfirmFn = (request: WebMCPConfirmationRequest) => Promise<boolean>

export interface WebMCPToolContext {
  userId: string
  confirm: ConfirmFn
  onToolInvoked: (toolName: string) => void
}

export function getBrowserModelContext(): BrowserModelContext | null {
  if (typeof document === 'undefined') return null
  const doc = document as Document & { modelContext?: BrowserModelContext }
  if (doc.modelContext && typeof doc.modelContext.registerTool === 'function') {
    return doc.modelContext
  }
  return null
}

export function okResult(data: unknown, message?: string): WebMCPToolResult {
  const payload = message ? { ok: true, message, data } : { ok: true, data }
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  }
}

export function errResult(code: string, message: string): WebMCPToolResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify({ ok: false, error: { code, message } }, null, 2),
      },
    ],
  }
}
