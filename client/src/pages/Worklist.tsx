import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  LayoutGrid,
  Rows3,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  UserPlus,
  ExternalLink,
  X,
  RefreshCw,
} from 'lucide-react';
import clsx from 'clsx';
import type {
  CasesResponse,
  InvestigationCase,
  CaseStatus,
  CasePriority,
} from '@shared/types';
import { getCases, assignCase, setCaseStatus } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { compactInr, croreNum } from '@/lib/format';
import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import { Shimmer } from '@/components/Loading';
import EmptyState from '@/components/EmptyState';

/* ------------------------------------------------------------------ *
 * Static presentation maps
 * ------------------------------------------------------------------ */

/** Per-status column accent (header dot + soft tint). */
const STATUS_ACCENT: Record<
  CaseStatus,
  { dot: string; chip: string; col: string }
> = {
  New: {
    dot: 'bg-slate-400',
    chip: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    col: 'border-slate-200',
  },
  Assigned: {
    dot: 'bg-govblue',
    chip: 'bg-govblue/10 text-govblue ring-1 ring-govblue/20',
    col: 'border-govblue/20',
  },
  'Under Investigation': {
    dot: 'bg-amber-500',
    chip: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    col: 'border-amber-200',
  },
  Recovered: {
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    col: 'border-emerald-200',
  },
  Closed: {
    dot: 'bg-slate-500',
    chip: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    col: 'border-slate-200',
  },
};

/** Priority pill classes (Critical/High/Medium/Low). */
const PRIORITY_BADGE: Record<CasePriority, string> = {
  Critical: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  High: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200',
  Medium: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  Low: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
};

const PRIORITY_DOT: Record<CasePriority, string> = {
  Critical: 'bg-red-500',
  High: 'bg-orange-500',
  Medium: 'bg-amber-500',
  Low: 'bg-slate-400',
};

/** Score → tier colour for the inline risk chip. */
function riskChipClass(score: number): string {
  if (score >= 70) return 'bg-red-50 text-red-700 ring-1 ring-red-200';
  if (score >= 40) return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200';
  return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200';
}

function truncate(text: string, max = 140): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

/* ------------------------------------------------------------------ *
 * Toast (inline, transient, non-blocking)
 * ------------------------------------------------------------------ */

interface ToastState {
  id: number;
  tone: 'success' | 'error';
  message: string;
}

function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastState;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const t = window.setTimeout(onDismiss, toast.tone === 'error' ? 6000 : 3200);
    return () => window.clearTimeout(t);
  }, [toast.id, toast.tone, onDismiss]);

  const success = toast.tone === 'success';
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        'flex items-start gap-2.5 rounded-xl px-4 py-3 shadow-lg ring-1 backdrop-blur transition',
        success
          ? 'bg-emerald-600/95 text-white ring-emerald-700/40'
          : 'bg-red-600/95 text-white ring-red-700/40',
      )}
    >
      {success ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <p className="text-sm font-medium leading-snug">{toast.message}</p>
      <button
        type="button"
        onClick={onDismiss}
        className="-mr-1 ml-1 shrink-0 rounded-md p-0.5 text-white/80 transition hover:bg-white/15 hover:text-white"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Small select control (assign / advance)
 * ------------------------------------------------------------------ */

interface InlineSelectProps {
  value: string;
  placeholder: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  icon?: ReactNode;
  className?: string;
}

function InlineSelect({
  value,
  placeholder,
  options,
  disabled,
  onChange,
  icon,
  className,
}: InlineSelectProps) {
  return (
    <label className={clsx('relative block', className)}>
      {icon ? (
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">
          {icon}
        </span>
      ) : null}
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={clsx(
          'w-full appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pr-7 text-xs font-medium text-slate-700',
          'transition hover:border-slate-300 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20',
          'disabled:cursor-not-allowed disabled:opacity-60',
          icon ? 'pl-8' : 'pl-2.5',
        )}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      <ChevronRight className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rotate-90 text-slate-400" />
    </label>
  );
}

/* ------------------------------------------------------------------ *
 * Case card
 * ------------------------------------------------------------------ */

interface CaseCardProps {
  c: InvestigationCase;
  officers: string[];
  statuses: CaseStatus[];
  busy: boolean;
  onAssign: (officer: string) => void;
  onAdvance: () => void;
  onSetStatus: (status: CaseStatus) => void;
}

function CaseCard({
  c,
  officers,
  statuses,
  busy,
  onAssign,
  onAdvance,
  onSetStatus,
}: CaseCardProps) {
  const idx = statuses.indexOf(c.status);
  const nextStatus =
    idx >= 0 && idx < statuses.length - 1 ? statuses[idx + 1] : null;

  return (
    <article
      className={clsx(
        'group relative rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition',
        'hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md',
        busy && 'opacity-70',
      )}
    >
      {/* priority accent rail */}
      <span
        className={clsx(
          'absolute inset-y-2 left-0 w-1 rounded-full',
          PRIORITY_DOT[c.priority],
        )}
        aria-hidden="true"
      />

      <div className="pl-2">
        {/* header: case id + priority */}
        <div className="flex items-start justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-tight text-slate-400">
            {c.id}
          </span>
          <span
            className={clsx(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              PRIORITY_BADGE[c.priority],
            )}
          >
            <span
              className={clsx('h-1.5 w-1.5 rounded-full', PRIORITY_DOT[c.priority])}
            />
            {c.priority}
          </span>
        </div>

        {/* title */}
        <h3 className="mt-1.5 text-sm font-semibold leading-snug text-slate-800">
          {c.title}
        </h3>

        {/* entity */}
        <div className="mt-1 flex items-center gap-1 text-xs">
          {c.gstin ? (
            <Link
              to={`/taxpayers/${c.gstin}`}
              className="inline-flex items-center gap-1 font-medium text-govblue transition hover:text-govdeep hover:underline"
            >
              {c.entityName}
              <ExternalLink className="h-3 w-3 opacity-60" />
            </Link>
          ) : (
            <span className="font-medium text-slate-600">{c.entityName}</span>
          )}
        </div>

        {/* summary */}
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {truncate(c.summary)}
        </p>

        {/* metrics row */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
            {compactInr(c.estimatedAmountCr * 1e7)}
          </span>
          <span
            className={clsx(
              'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold',
              riskChipClass(c.riskScore),
            )}
            title="Composite risk score"
          >
            Risk {Math.round(c.riskScore)}
          </span>
        </div>

        {/* assigned officer */}
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px]">
          <span
            className={clsx(
              'flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold',
              c.assignedOfficer
                ? 'bg-govblue/10 text-govblue'
                : 'bg-slate-100 text-slate-400',
            )}
          >
            {c.assignedOfficer
              ? c.assignedOfficer
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')
              : '—'}
          </span>
          {c.assignedOfficer ? (
            <span className="font-medium text-slate-600">
              {c.assignedOfficer}
            </span>
          ) : (
            <span className="italic text-slate-400">Unassigned</span>
          )}
        </div>

        {/* actions */}
        <div className="mt-3 flex flex-col gap-1.5 border-t border-slate-100 pt-3">
          <InlineSelect
            value=""
            placeholder={c.assignedOfficer ? 'Reassign officer…' : 'Assign officer…'}
            options={officers}
            disabled={busy}
            onChange={(officer) => officer && onAssign(officer)}
            icon={<UserPlus className="h-3.5 w-3.5" />}
          />

          {nextStatus ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={onAdvance}
                className={clsx(
                  'flex flex-1 items-center justify-center gap-1 rounded-lg bg-govblue px-2.5 py-1.5 text-xs font-semibold text-white',
                  'transition hover:bg-govdeep focus:outline-none focus:ring-2 focus:ring-govblue/30',
                  'disabled:cursor-not-allowed disabled:opacity-60',
                )}
                title={`Move to ${nextStatus}`}
              >
                Advance → {nextStatus}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <InlineSelect
                value=""
                placeholder="…"
                options={statuses.filter((s) => s !== c.status)}
                disabled={busy}
                onChange={(s) => s && onSetStatus(s as CaseStatus)}
                className="w-24 shrink-0"
              />
            </div>
          ) : (
            <InlineSelect
              value=""
              placeholder="Change status…"
              options={statuses.filter((s) => s !== c.status)}
              disabled={busy}
              onChange={(s) => s && onSetStatus(s as CaseStatus)}
            />
          )}
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ *
 * Skeletons
 * ------------------------------------------------------------------ */

function ColumnSkeleton() {
  return (
    <div className="flex w-72 shrink-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
      <Shimmer className="h-5 w-2/3" />
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
        >
          <Shimmer className="h-3 w-1/3" />
          <Shimmer className="mt-2 h-4 w-3/4" />
          <Shimmer className="mt-2 h-3 w-1/2" />
          <Shimmer className="mt-3 h-6 w-2/3" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

type ViewMode = 'board' | 'table';

export default function Worklist() {
  const { data, loading, error, reload } = useAsync<CasesResponse>(
    () => getCases(),
    [],
  );

  // Locally-mutable case list (seeded from server, then optimistically updated).
  const [cases, setCases] = useState<InvestigationCase[]>([]);
  const [view, setView] = useState<ViewMode>('board');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [officerFilter, setOfficerFilter] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (data?.cases) setCases(data.cases);
  }, [data]);

  const fireToast = useCallback(
    (tone: ToastState['tone'], message: string) => {
      setToast({ id: Date.now() + Math.random(), tone, message });
    },
    [],
  );

  const officers = data?.officers ?? [];
  const statuses = data?.statuses ?? [];

  /* ----- mutations (optimistic with rollback on failure) ----- */

  const applyUpdate = useCallback((updated: InvestigationCase) => {
    setCases((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)),
    );
  }, []);

  const handleAssign = useCallback(
    async (c: InvestigationCase, officer: string) => {
      setBusyId(c.id);
      try {
        const updated = await assignCase(c.id, officer);
        applyUpdate(updated);
        fireToast(
          'success',
          `${c.id} assigned to ${officer}${
            updated.status !== c.status ? ` · moved to ${updated.status}` : ''
          }.`,
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Assignment failed.';
        fireToast('error', `Could not assign ${c.id}: ${msg}`);
      } finally {
        setBusyId(null);
      }
    },
    [applyUpdate, fireToast],
  );

  const handleStatus = useCallback(
    async (c: InvestigationCase, status: CaseStatus) => {
      if (status === c.status) return;
      setBusyId(c.id);
      try {
        const updated = await setCaseStatus(c.id, status);
        applyUpdate(updated);
        fireToast('success', `${c.id} moved to ${status}.`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Status update failed.';
        fireToast('error', `Could not update ${c.id}: ${msg}`);
      } finally {
        setBusyId(null);
      }
    },
    [applyUpdate, fireToast],
  );

  /* ----- filtering ----- */

  const filtered = useMemo(() => {
    return cases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (officerFilter) {
        if (officerFilter === '__unassigned__') {
          if (c.assignedOfficer) return false;
        } else if (c.assignedOfficer !== officerFilter) {
          return false;
        }
      }
      return true;
    });
  }, [cases, statusFilter, officerFilter]);

  /* ----- header strip aggregates (over the full board, not filtered) ----- */

  const totals = useMemo(() => {
    const byStatus: Record<string, { count: number; cr: number }> = {};
    for (const s of statuses) byStatus[s] = { count: 0, cr: 0 };
    let totalCr = 0;
    for (const c of cases) {
      if (!byStatus[c.status]) byStatus[c.status] = { count: 0, cr: 0 };
      byStatus[c.status].count += 1;
      byStatus[c.status].cr += c.estimatedAmountCr;
      totalCr += c.estimatedAmountCr;
    }
    return { byStatus, totalCr, count: cases.length };
  }, [cases, statuses]);

  /* ----- view-mode toggle control (page header action) ----- */

  const viewToggle = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => reload()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-800"
        title="Reload from server"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Refresh
      </button>
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
        <button
          type="button"
          onClick={() => setView('board')}
          className={clsx(
            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
            view === 'board'
              ? 'bg-govblue text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-800',
          )}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          Board
        </button>
        <button
          type="button"
          onClick={() => setView('table')}
          className={clsx(
            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
            view === 'table'
              ? 'bg-govblue text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-800',
          )}
        >
          <Rows3 className="h-3.5 w-3.5" />
          Table
        </button>
      </div>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Investigation Worklist"
        subtitle="Assign, track and advance fake-ITC fraud cases across Uttarakhand SGST"
        icon={<ClipboardList className="h-5 w-5" />}
        actions={!loading && !error ? viewToggle : undefined}
      />

      {/* ---- toast region ---- */}
      {toast ? (
        <div className="fixed bottom-6 right-6 z-50 w-80 max-w-[calc(100vw-3rem)]">
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </div>
      ) : null}

      {/* ---- error ---- */}
      {error ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Could not load the investigation worklist"
          message={error}
          action={
            <button
              type="button"
              onClick={() => reload()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-govblue px-4 py-2 text-sm font-semibold text-white transition hover:bg-govdeep"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
          }
        />
      ) : loading ? (
        /* ---- loading skeletons ---- */
        <div className="flex gap-4 overflow-x-auto pb-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <ColumnSkeleton key={i} />
          ))}
        </div>
      ) : (
        <>
          {/* ---- header strip: counts per column + total exposure ---- */}
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {statuses.map((s) => {
              const t = totals.byStatus[s] ?? { count: 0, cr: 0 };
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === s ? '' : s))
                  }
                  className={clsx(
                    'rounded-xl border bg-white px-3.5 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md',
                    statusFilter === s
                      ? 'border-govblue ring-2 ring-govblue/20'
                      : 'border-slate-200',
                  )}
                  title={`Filter to ${s}`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={clsx(
                        'h-2 w-2 rounded-full',
                        STATUS_ACCENT[s].dot,
                      )}
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {s}
                    </span>
                  </div>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                    {t.count}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">
                    {compactInr(t.cr * 1e7)} exposure
                  </p>
                </button>
              );
            })}
            {/* total exposure tile */}
            <div className="rounded-xl border border-govdeep/20 bg-gradient-to-br from-govdeep to-govblue px-3.5 py-3 text-white shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-white/70">
                Total exposure
              </span>
              <p className="mt-1.5 text-2xl font-bold tracking-tight">
                ₹{croreNum(totals.totalCr * 1e7).toFixed(2)} Cr
              </p>
              <p className="text-[11px] font-medium text-white/70">
                {totals.count} active case{totals.count === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* ---- filters ---- */}
          <Card className="mb-5" bodyClassName="flex flex-wrap items-center gap-3 py-3.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Filter
            </span>
            <label className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-8 text-xs font-medium text-slate-700 transition hover:border-slate-300 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20"
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <ChevronRight className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rotate-90 text-slate-400" />
            </label>
            <label className="relative">
              <select
                value={officerFilter}
                onChange={(e) => setOfficerFilter(e.target.value)}
                className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-8 text-xs font-medium text-slate-700 transition hover:border-slate-300 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20"
              >
                <option value="">All officers</option>
                <option value="__unassigned__">Unassigned</option>
                {officers.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <ChevronRight className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rotate-90 text-slate-400" />
            </label>
            {(statusFilter || officerFilter) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  setOfficerFilter('');
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <span className="ml-auto text-xs font-medium text-slate-500">
              Showing {filtered.length} of {cases.length} cases
            </span>
          </Card>

          {/* ---- board / table ---- */}
          {view === 'board' ? (
            <div className="flex gap-4 overflow-x-auto pb-3">
              {statuses
                .filter((s) => !statusFilter || s === statusFilter)
                .map((s) => {
                  const colCases = filtered.filter((c) => c.status === s);
                  const colCr = colCases.reduce(
                    (sum, c) => sum + c.estimatedAmountCr,
                    0,
                  );
                  return (
                    <section
                      key={s}
                      className={clsx(
                        'flex w-72 shrink-0 flex-col rounded-2xl border bg-slate-50/60',
                        STATUS_ACCENT[s].col,
                      )}
                    >
                      <header className="flex items-center justify-between gap-2 border-b border-slate-200/70 px-3.5 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={clsx(
                              'h-2.5 w-2.5 rounded-full',
                              STATUS_ACCENT[s].dot,
                            )}
                          />
                          <h2 className="text-sm font-semibold text-slate-700">
                            {s}
                          </h2>
                          <span
                            className={clsx(
                              'rounded-full px-2 py-0.5 text-[11px] font-bold',
                              STATUS_ACCENT[s].chip,
                            )}
                          >
                            {colCases.length}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-400">
                          {compactInr(colCr * 1e7)}
                        </span>
                      </header>
                      <div className="flex flex-1 flex-col gap-3 p-3">
                        {colCases.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 bg-white/50 px-3 py-10 text-center">
                            <ClipboardList className="h-5 w-5 text-slate-300" />
                            <p className="text-xs font-medium text-slate-400">
                              No cases here
                            </p>
                          </div>
                        ) : (
                          colCases.map((c) => (
                            <CaseCard
                              key={c.id}
                              c={c}
                              officers={officers}
                              statuses={statuses}
                              busy={busyId === c.id}
                              onAssign={(officer) => handleAssign(c, officer)}
                              onAdvance={() => {
                                const idx = statuses.indexOf(c.status);
                                const next =
                                  idx >= 0 && idx < statuses.length - 1
                                    ? statuses[idx + 1]
                                    : null;
                                if (next) handleStatus(c, next);
                              }}
                              onSetStatus={(status) => handleStatus(c, status)}
                            />
                          ))
                        )}
                      </div>
                    </section>
                  );
                })}
            </div>
          ) : (
            <TableView
              cases={filtered}
              officers={officers}
              statuses={statuses}
              busyId={busyId}
              onAssign={handleAssign}
              onStatus={handleStatus}
            />
          )}
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Table view (alternative to the kanban board)
 * ------------------------------------------------------------------ */

interface TableViewProps {
  cases: InvestigationCase[];
  officers: string[];
  statuses: CaseStatus[];
  busyId: string | null;
  onAssign: (c: InvestigationCase, officer: string) => void;
  onStatus: (c: InvestigationCase, status: CaseStatus) => void;
}

function TableView({
  cases,
  officers,
  statuses,
  busyId,
  onAssign,
  onStatus,
}: TableViewProps) {
  if (cases.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardList className="h-6 w-6" />}
        title="No matching cases"
        message="Adjust the status or officer filter to see investigation cases."
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/70 bg-white shadow-card">
      <table className="w-full min-w-[920px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <th className="px-4 py-3 font-semibold">Case</th>
            <th className="px-4 py-3 font-semibold">Entity</th>
            <th className="px-4 py-3 font-semibold">Priority</th>
            <th className="px-4 py-3 text-right font-semibold">Exposure</th>
            <th className="px-4 py-3 text-right font-semibold">Risk</th>
            <th className="px-4 py-3 font-semibold">Officer</th>
            <th className="px-4 py-3 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => (
            <tr
              key={c.id}
              className={clsx(
                'border-b border-slate-50 transition last:border-0 hover:bg-slate-50/70',
                busyId === c.id && 'opacity-70',
              )}
            >
              <td className="px-4 py-3 align-top">
                <span className="font-mono text-[11px] font-semibold text-slate-400">
                  {c.id}
                </span>
                <p className="mt-0.5 max-w-[16rem] text-sm font-semibold leading-snug text-slate-800">
                  {c.title}
                </p>
              </td>
              <td className="px-4 py-3 align-top">
                {c.gstin ? (
                  <Link
                    to={`/taxpayers/${c.gstin}`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-govblue transition hover:text-govdeep hover:underline"
                  >
                    {c.entityName}
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </Link>
                ) : (
                  <span className="text-sm font-medium text-slate-600">
                    {c.entityName}
                  </span>
                )}
              </td>
              <td className="px-4 py-3 align-top">
                <span
                  className={clsx(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                    PRIORITY_BADGE[c.priority],
                  )}
                >
                  <span
                    className={clsx(
                      'h-1.5 w-1.5 rounded-full',
                      PRIORITY_DOT[c.priority],
                    )}
                  />
                  {c.priority}
                </span>
              </td>
              <td className="px-4 py-3 text-right align-top font-semibold tabular-nums text-slate-700">
                {compactInr(c.estimatedAmountCr * 1e7)}
              </td>
              <td className="px-4 py-3 text-right align-top">
                <span
                  className={clsx(
                    'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                    riskChipClass(c.riskScore),
                  )}
                >
                  {Math.round(c.riskScore)}
                </span>
              </td>
              <td className="px-4 py-3 align-top">
                <InlineSelect
                  value=""
                  placeholder={c.assignedOfficer ?? 'Unassigned'}
                  options={officers}
                  disabled={busyId === c.id}
                  onChange={(officer) => officer && onAssign(c, officer)}
                  icon={<UserPlus className="h-3.5 w-3.5" />}
                  className="w-44"
                />
              </td>
              <td className="px-4 py-3 align-top">
                <InlineSelect
                  value=""
                  placeholder={c.status}
                  options={statuses.filter((s) => s !== c.status)}
                  disabled={busyId === c.id}
                  onChange={(s) => s && onStatus(c, s as CaseStatus)}
                  className="w-44"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
