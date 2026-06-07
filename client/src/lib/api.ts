/**
 * UK-TRIScan — typed API client
 * -----------------------------
 * One thin, strongly-typed function per server endpoint. All calls go through
 * `request()`, which resolves the base URL, performs the fetch and throws a
 * descriptive Error (carrying the server's ApiError.error/detail) on !ok.
 */
import type {
  KpiSummary,
  TaxpayerListResponse,
  TaxpayerDetail,
  NetworkResponse,
  CasesResponse,
  InvestigationCase,
  CaseStatus,
  AlertsResponse,
  ApiError,
  AssignCaseBody,
  UpdateCaseStatusBody,
} from '@shared/types';

const BASE: string =
  import.meta.env.VITE_API_BASE ?? 'http://localhost:4000';

/** Query params for the taxpayer list endpoint. */
export interface TaxpayerQuery {
  search?: string;
  sector?: string;
  location?: string;
  risk?: string;
  status?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

function isApiError(x: unknown): x is ApiError {
  return (
    typeof x === 'object' &&
    x !== null &&
    typeof (x as { error?: unknown }).error === 'string'
  );
}

/** Core fetch wrapper: prepends BASE, parses JSON, throws on non-2xx. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'network error';
    throw new Error(`Unable to reach UK-TRIScan service: ${reason}`);
  }

  let payload: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    if (isApiError(payload)) {
      const detail = payload.detail ? ` — ${payload.detail}` : '';
      throw new Error(`${payload.error}${detail}`);
    }
    throw new Error(`Request failed (${res.status} ${res.statusText})`);
  }

  return payload as T;
}

/** Build a querystring from defined TaxpayerQuery params (skips undefined/empty). */
function buildQuery(q: TaxpayerQuery): string {
  const sp = new URLSearchParams();
  const entries: [string, string | number | undefined][] = [
    ['search', q.search],
    ['sector', q.sector],
    ['location', q.location],
    ['risk', q.risk],
    ['status', q.status],
    ['sort', q.sort],
    ['dir', q.dir],
    ['page', q.page],
    ['pageSize', q.pageSize],
  ];
  for (const [key, val] of entries) {
    if (val === undefined || val === null) continue;
    const s = String(val).trim();
    if (s === '') continue;
    sp.set(key, s);
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

/* ------------------------------------------------------------------ *
 * Endpoint functions
 * ------------------------------------------------------------------ */

export function getSummary(): Promise<KpiSummary> {
  return request<KpiSummary>('/api/summary');
}

export function getTaxpayers(q: TaxpayerQuery = {}): Promise<TaxpayerListResponse> {
  return request<TaxpayerListResponse>(`/api/taxpayers${buildQuery(q)}`);
}

export function getTaxpayer(gstin: string): Promise<TaxpayerDetail> {
  return request<TaxpayerDetail>(`/api/taxpayers/${encodeURIComponent(gstin)}`);
}

export function getNetwork(gstin?: string): Promise<NetworkResponse> {
  const path = gstin
    ? `/api/network/${encodeURIComponent(gstin)}`
    : '/api/network';
  return request<NetworkResponse>(path);
}

export function getCases(): Promise<CasesResponse> {
  return request<CasesResponse>('/api/cases');
}

export function assignCase(
  id: string,
  officer: string,
): Promise<InvestigationCase> {
  const body: AssignCaseBody = { officer };
  return request<InvestigationCase>(
    `/api/cases/${encodeURIComponent(id)}/assign`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}

export function setCaseStatus(
  id: string,
  status: CaseStatus,
): Promise<InvestigationCase> {
  const body: UpdateCaseStatusBody = { status };
  return request<InvestigationCase>(
    `/api/cases/${encodeURIComponent(id)}/status`,
    { method: 'POST', body: JSON.stringify(body) },
  );
}

export function getAlerts(): Promise<AlertsResponse> {
  return request<AlertsResponse>('/api/alerts');
}
