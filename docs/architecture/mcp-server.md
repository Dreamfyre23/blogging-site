# Remote MCP Server Architecture & Deployment

## Hosting Decision

The remote Model Context Protocol (MCP) server is hosted directly inside the existing Next.js 16 App Router application at `/mcp` (`src/app/mcp/route.ts`) using `@modelcontextprotocol/sdk`'s `WebStandardStreamableHTTPServerTransport` in **stateless mode** (`sessionIdGenerator: undefined`, `enableJsonResponse: true`) on the Node.js runtime (`runtime = 'nodejs'`).

### Why Next.js App Router (Stateless Streamable HTTP) vs. Separate Service
- **Zero business-logic duplication:** `/mcp` executes directly against the shared Postgres execution engine (`public.mcp_oauth_execute` and `public.api_v1_execute`) and storage validation logic (`src/lib/api/validation/requests.ts`).
- **Horizontally scalable:** Because no in-memory session map or persistent socket registry is held per server instance, multiple Next.js containers or serverless workers can handle consecutive MCP requests reliably.
- **Standalone extraction path:** All MCP tool/resource/prompt definitions live independently in `src/lib/mcp/` and can be mounted inside a standalone Node HTTP server later with zero tool rewrites if dedicated long-lived SSE streaming becomes necessary.

## OAuth 2.1 Authorization Flow

Supabase's hosted OAuth 2.1 Server discovery endpoint returned `404` on this project, so the platform provides a standard, self-contained OAuth 2.1 Authorization Server backed by Supabase Auth user authentication and PostgreSQL:

- Protected Resource Metadata (RFC 9728): `/.well-known/oauth-protected-resource` and `/.well-known/oauth-protected-resource/mcp`
- Authorization Server Metadata (RFC 8414): `/.well-known/oauth-authorization-server`
- Dynamic Client Registration (RFC 7591): `POST /api/oauth/register`
- User Consent UI (Supabase Auth session + PKCE `S256`): `GET /oauth/authorize` → `POST /api/oauth/authorize`
- Code Exchange & Refresh Rotation: `POST /api/oauth/token`
- Token Revocation (RFC 7009): `POST /api/oauth/revoke`
- Optional compatibility: Scoped Personal API Tokens (`Authorization: Bearer bp_live_...`) are also accepted on `/mcp`.

## Production Environment Variables

- `NEXT_PUBLIC_SITE_URL` — Public HTTPS origin (e.g. `https://blog.example.com`) used for OAuth discovery metadata, `resource` audience checks, and documentation URLs.
- `VITE_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase project URL and publishable key.
- `SUPABASE_SERVICE_ROLE_KEY` — Server-only key (never prefix with `NEXT_PUBLIC_`) required for headless `upload_article_image` uploads to Supabase Storage.
- `MCP_ALLOWED_HOSTS` (optional) — Comma-separated allowed `Host` header values for DNS rebinding protection.
- `MCP_ALLOWED_ORIGINS` (optional) — Comma-separated extra browser origins permitted to call `/mcp` via CORS.
