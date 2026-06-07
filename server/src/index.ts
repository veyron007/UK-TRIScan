/**
 * index.ts — UK-TRIScan Express application entry point.
 * ==================================================================
 * Boots the HTTP server for the Tax Revenue Intelligence pitch demo.
 *
 *   - CORS open (dev convenience for the Vite client on :5173).
 *   - JSON body parsing for the case-mutation POST routes.
 *   - All endpoints under /api (see routes.ts / CONTRACT.md §5).
 *   - A 404 handler returning a typed ApiError.
 *   - A terminal error-handling middleware that NEVER crashes the process and
 *     always responds with a 500 ApiError.
 *
 * 100% synthetic in-memory data — no DB, no external network calls, no secrets.
 */

import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';

import type { ApiError } from '../../shared/types.js';
import { router as apiRouter } from './routes.js';

const PORT = Number(process.env.PORT) || 4000;

const app = express();

// Open CORS for the demo (Vite dev origin on :5173 and any other local origin).
app.use(cors());

// Parse JSON request bodies (used by POST /api/cases/:id/assign | /status).
app.use(express.json());

// Lightweight request logger (optional, harmless in the demo).
app.use((req: Request, _res: Response, next: NextFunction) => {
  // eslint-disable-next-line no-console
  console.log(`${new Date().toISOString()}  ${req.method} ${req.originalUrl}`);
  next();
});

// Mount the API. Full paths become /api/summary, /api/taxpayers, etc.
app.use('/api', apiRouter);

// 404 — unknown route. Typed ApiError envelope.
app.use((req: Request, res: Response) => {
  const body: ApiError = {
    error: 'Not found',
    detail: `No route for ${req.method} ${req.originalUrl}.`,
  };
  res.status(404).json(body);
});

// Terminal error handler. Express routes errors here; this must never rethrow.
// The four-argument signature is required for Express to treat it as an error
// handler. We log and return a generic 500 ApiError so the process stays up.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // eslint-disable-next-line no-console
  console.error('Unhandled error in API request:', err);
  if (res.headersSent) return;
  const body: ApiError = {
    error: 'Internal server error',
    detail: 'An unexpected error occurred while processing the request.',
  };
  res.status(500).json(body);
});

// Last line of defence: never let an async/unhandled failure kill the demo.
process.on('uncaughtException', (err) => {
  // eslint-disable-next-line no-console
  console.error('uncaughtException (kept alive):', err);
});
process.on('unhandledRejection', (reason) => {
  // eslint-disable-next-line no-console
  console.error('unhandledRejection (kept alive):', reason);
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(
    `UK-TRIScan API  ->  http://localhost:${PORT}  (synthetic demo data)`,
  );
});

export { app };
