# Infrastructure

Infrastructure configuration, database schemas, and deployment notes for **Khám Phá Đắk Lắk**.

## Components

- **Database & Storage (`supabase/migrations/`)**: PostgreSQL schema (`users`, `sessions`, `posts`, `stays`, `logistics`, `place_prices`, `ai_traces`), RLS policies, and the `uploads` Storage bucket. When Supabase credentials are omitted locally, `backend/db/database.ts` falls back to Node's built-in `node:sqlite` (`backend/data/daklak.db`) and local disk uploads (`backend/uploads/`).
- **Serverless Hosting (`vercel/`)**: Deployed to Vercel with static Vite assets (`dist/`) and a Node 24 Serverless Function (`api/index.mjs`) loading the esbuild-bundled Express app (`backend/bundle/app.mjs`).
- **Observability**: Optional Arize AX OpenTelemetry OTLP trace export configured via `ARIZE_*` environment variables in `backend/config.ts`.
