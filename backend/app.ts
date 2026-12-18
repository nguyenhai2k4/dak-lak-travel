import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { DIST_DIR, IS_VERCEL, UPLOADS_DIR } from './config.ts';
import { isUsingSupabase } from './db/database.ts';
import { ensureSeedData } from './db/seed.ts';
import { globalErrorHandler } from './middleware/errorHandler.ts';
import { apiRouter } from './router/index.ts';
import { initArizeTelemetry } from './services/ai/arizeTelemetry.ts';

try {
  initArizeTelemetry();
} catch (err) {
  console.warn('[Arize AX] Telemetry initialization skipped:', err instanceof Error ? err.message : err);
}

let seedPromise: Promise<void> | null = null;

export function ensureSeedReady(): Promise<void> {
  if (!seedPromise) {
    seedPromise = ensureSeedData().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Health check (lightweight, also reports DB backend)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    database: isUsingSupabase() ? 'supabase' : 'sqlite',
  });
});

// Lazily ensure initial seed data is ready before API requests (works for both serverless & long-lived servers)
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureSeedReady();
    next();
  } catch (err) {
    next(err);
  }
});

// Local uploaded images fallback (when not using Supabase Storage)
if (!isUsingSupabase()) {
  try {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    app.use('/uploads', express.static(UPLOADS_DIR));
  } catch {
    // Ignore if filesystem is read-only
  }
}

// API routes
app.use('/api', apiRouter);

// Serve built SPA in standalone Node production mode (Vercel serves dist/ via CDN)
if (!IS_VERCEL && process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Global JSON error handler for API routes
app.use(globalErrorHandler);

export default app;
