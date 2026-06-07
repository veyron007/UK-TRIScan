/**
 * routes.ts — UK-TRIScan REST API router.
 * ==================================================================
 * Implements EXACTLY the endpoints in CONTRACT.md §5, mounted under /api by
 * index.ts (so the live paths are /api/summary, /api/taxpayers, etc.).
 *
 * The router is a thin, defensive layer over server/src/store.ts:
 *   - it never throws uncaught (errors bubble to the index.ts error handler);
 *   - it validates/normalises input and returns typed `ApiError` JSON on 4xx;
 *   - it imports types from the shared contract and never redefines them.
 *
 * Every response body is one of the shared interfaces. All data is synthetic.
 */

import { Router, type Request, type Response } from 'express';

import type {
  ApiError,
  AssignCaseBody,
  CaseStatus,
  UpdateCaseStatusBody,
} from '../../shared/types.js';

import {
  getSummary,
  listTaxpayers,
  getTaxpayer,
  getNetwork,
  getCases,
  assignCase,
  setCaseStatus,
  getAlerts,
  type TaxpayerQuery,
} from './store.js';

export const router = Router();

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

/** Send a typed ApiError envelope with the given HTTP status. */
function fail(res: Response, status: number, error: string, detail?: string): void {
  const body: ApiError = detail ? { error, detail } : { error };
  res.status(status).json(body);
}

/** Coerce a query-string param to a single trimmed string (or undefined). */
function str(v: unknown): string | undefined {
  if (Array.isArray(v)) v = v[0];
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t.length ? t : undefined;
}

/** Valid case statuses — used to validate POST /cases/:id/status bodies. */
const CASE_STATUS_VALUES: readonly CaseStatus[] = [
  'New',
  'Assigned',
  'Under Investigation',
  'Recovered',
  'Closed',
];

function isCaseStatus(v: unknown): v is CaseStatus {
  return typeof v === 'string' && (CASE_STATUS_VALUES as readonly string[]).includes(v);
}

/* ------------------------------------------------------------------ *
 * Liveness
 * ------------------------------------------------------------------ */

router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

/* ------------------------------------------------------------------ *
 * Dashboard summary
 * ------------------------------------------------------------------ */

router.get('/summary', (_req: Request, res: Response) => {
  res.json(getSummary());
});

/* ------------------------------------------------------------------ *
 * Taxpayers — list + 360° detail
 * ------------------------------------------------------------------ */

router.get('/taxpayers', (req: Request, res: Response) => {
  // The store performs the heavy validation/clamping (enum checks, pagination
  // bounds, default sort). We just normalise the raw query into its shape; any
  // unrecognised filter / sort / dir value is harmlessly ignored downstream.
  const query: TaxpayerQuery = {
    search: str(req.query.search),
    sector: str(req.query.sector),
    location: str(req.query.location),
    risk: str(req.query.risk),
    status: str(req.query.status),
    sort: str(req.query.sort),
    dir: str(req.query.dir),
    page: str(req.query.page),
    pageSize: str(req.query.pageSize),
  };
  res.json(listTaxpayers(query));
});

router.get('/taxpayers/:gstin', (req: Request, res: Response) => {
  const detail = getTaxpayer(req.params.gstin);
  if (!detail) {
    return fail(res, 404, 'Taxpayer not found', `No registered firm matches GSTIN ${req.params.gstin}.`);
  }
  res.json(detail);
});

/* ------------------------------------------------------------------ *
 * Fraud network graph
 * ------------------------------------------------------------------ */

// Default: the RING-STG-01 closed loop (no gstin supplied).
router.get('/network', (_req: Request, res: Response) => {
  const network = getNetwork();
  if (!network) {
    // Should not happen for the default ring graph, but stay defensive.
    return fail(res, 404, 'Network unavailable', 'No default fraud network could be assembled.');
  }
  res.json(network);
});

router.get('/network/:gstin', (req: Request, res: Response) => {
  const network = getNetwork(req.params.gstin);
  if (!network) {
    return fail(res, 404, 'Network not found', `No network graph for GSTIN ${req.params.gstin}.`);
  }
  res.json(network);
});

/* ------------------------------------------------------------------ *
 * Investigation cases
 * ------------------------------------------------------------------ */

router.get('/cases', (_req: Request, res: Response) => {
  res.json(getCases());
});

router.post('/cases/:id/assign', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Partial<AssignCaseBody>;
  const officer = typeof body.officer === 'string' ? body.officer.trim() : '';
  if (!officer) {
    return fail(res, 400, 'Missing officer', 'Request body must include a non-empty "officer".');
  }
  const updated = assignCase(req.params.id, officer);
  if (!updated) {
    return fail(res, 404, 'Case not found', `No investigation case matches id ${req.params.id}.`);
  }
  res.json(updated);
});

router.post('/cases/:id/status', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Partial<UpdateCaseStatusBody>;
  if (!isCaseStatus(body.status)) {
    return fail(
      res,
      400,
      'Invalid status',
      `"status" must be one of: ${CASE_STATUS_VALUES.join(', ')}.`,
    );
  }
  const updated = setCaseStatus(req.params.id, body.status);
  if (!updated) {
    return fail(res, 404, 'Case not found', `No investigation case matches id ${req.params.id}.`);
  }
  res.json(updated);
});

/* ------------------------------------------------------------------ *
 * Alerts feed
 * ------------------------------------------------------------------ */

router.get('/alerts', (_req: Request, res: Response) => {
  res.json(getAlerts());
});

export default router;
