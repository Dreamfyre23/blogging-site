# Blogging Platform

A public, multi-user blogging platform inspired by Hashnode and Medium. This repository is currently initialized with a modular, feature-based frontend architecture ready for future feature development.

## Tech Stack

- **Frontend:** React 19, TypeScript (strict mode), Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router 8
- **UI & Icons:** shadcn/ui (configured via `components.json`), Lucide React
- **Planned Backend:** Supabase (PostgreSQL, Auth, Storage, Edge Functions) — not yet integrated
- **Planned Editor:** Tiptap — not yet integrated

> **Note on Tailwind CSS v4:** Styling uses the native Vite plugin (`@tailwindcss/vite`) and CSS-first configuration in `src/styles/globals.css`, so `postcss.config.js` and `tailwind.config.js` are not required.

## Prerequisites

- Node.js (tested with v26.15.0)
- npm (tested with 11.21.3)

## Getting Started

1. Install project dependencies:

   ```bash
   npm install
   ```

2. Create a local environment file from the example when Supabase integration begins:

   ```bash
   cp .env.example .env
   ```

   Populate `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with your Supabase project credentials. Do not commit `.env`.

3. Start the development server:

   ```bash
   npm run dev
   ```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check (`tsc -b`) and build for production |
| `npm run preview` | Preview the production build locally |
| `npm run typecheck` | Run TypeScript type checking without emitting files |
| `npm run lint` | Run ESLint across the repository |

## Project Structure

```text
├── public/                 # Static assets served directly (images, icons, favicon)
├── src/
│   ├── app/                # Application shell (router, providers, layouts, App.tsx)
│   ├── assets/             # Imported static assets
│   ├── components/         # Shared UI components (ui, common, navigation, feedback)
│   ├── config/             # Environment and app configuration
│   ├── constants/          # Shared constants
│   ├── features/           # Domain-oriented feature modules (auth, articles, editor, etc.)
│   ├── hooks/              # Shared custom hooks
│   ├── lib/                # Third-party utilities and helpers (shadcn cn, future Supabase client)
│   ├── pages/              # Route-level pages (public, auth, dashboard, errors)
│   ├── services/           # Shared API/data service modules
│   ├── styles/             # Global styles and Tailwind CSS theme tokens
│   ├── types/              # Shared TypeScript types
│   └── utils/              # Pure utility functions
├── supabase/               # Future database migrations, edge functions, and seed data
└── docs/                   # Architecture, database, and API documentation
```

Path alias `@/` maps to `src/` in both TypeScript and Vite.
