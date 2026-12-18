# Vercel Deployment Notes

Vercel requires `vercel.json` and the serverless entrypoint `api/index.mjs` to remain at the repository root.

- `vercel.json` runs `npm run build` (`tsc -b && vite build && npm run build:api`), outputs static assets to `dist/`, and includes `backend/bundle/**` in the `api/index.mjs` function.
- `scripts/build-api.mjs` bundles `backend/app.ts` into `backend/bundle/app.mjs` for Node 24 ESM compatibility.
- `api/index.mjs` imports and re-exports `../backend/bundle/app.mjs`.
