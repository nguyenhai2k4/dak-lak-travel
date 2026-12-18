# Implementation Notes & Codebase Layout

This document describes the modular organization of the **Khám Phá Đắk Lắk** repository.

## Top-Level Boundaries

- **`frontend/`** — React 19 + Vite 8 + Tailwind CSS v4 Single Page Application:
  - `assets/` — Static assets served via Vite `publicDir` (e.g., `dak-lak-logo.png`).
  - `styles/` — Global styles and Tailwind theme tokens (`index.css`).
  - `layouts/` — Page shell layouts (`PublicLayout.tsx`, `AdminLayout.tsx`).
  - `components/` — Shared UI components (`Header`, `Footer`, `ToastNotification`, `DesignSystemDrawer`, `RichTextEditor`).
  - `features/` — Feature-scoped UI modules (`landing/`, `planner/`, `ai/`, `backpack/`).
  - `pages/` — Route-level pages (`HomePage`, `BlogPostPage`, `admin/*`).
  - `stores/` — React Context providers (`AppContext`, `AdminAuthContext`).
  - `hooks/` — Reusable React hooks (`useAppContext`, `useAdminAuth`, `useScrolled`).
  - `services/` — Typed REST clients (`aiApi`, `cmsApi`).
  - `data/` — Frontend-only UI i18n dictionary (`i18n.ts`).
  - `utils/` — Browser utilities (`clipboard`, `legacyFallbackPosts`, `youtube`).
- **`backend/`** — Express 5 API, LangGraph AI Concierge, CMS, and tests:
  - `app.ts` / `index.ts` / `config.ts` — Express application factory, server bootstrap, and environment configuration.
  - `middleware/` — Auth guards, service/global error handlers, rate limiting, and Multer upload middleware.
  - `router/` — Express route definitions mounted under `/api`.
  - `controllers/` — Request validation, service invocation, and HTTP response mapping.
  - `services/` — Domain logic organized by subdomain (`auth/`, `ai/`, `cms/`).
  - `utils/` — Shared backend helpers (`errors`, `sanitize`, `slugify`).
  - `db/` — Dual database adapter (`database.ts` SQLite fallback + `supabaseClient.ts`) and seeders.
  - `tests/` — Node test runner suites (`*.test.ts`) and fixtures.
  - `bundle/` — Built ESM bundle (`app.mjs`) consumed by `api/index.mjs` on Vercel.
- **`shared/`** — Cross-cutting domain types (`types/`), catalog/place/season data (`data/`), and pure helpers (`utils/`) imported by `frontend/`, `backend/`, and `cli/`.
- **`cli/`** — Bilingual Markdown-first CMS CLI (`npm run cms`).
- **`infra/`** — Database migrations (`supabase/migrations/`) and deployment documentation (`vercel/`).
- **`docs/`** — Designs, prototypes, plans, implementations, roadmaps, and demo media.
