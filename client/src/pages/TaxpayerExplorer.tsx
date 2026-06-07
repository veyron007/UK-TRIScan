import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Search,
  X,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  AlertTriangle,
  SearchX,
  Boxes,
} from 'lucide-react';
import clsx from 'clsx';

import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import RiskBadge from '@/components/RiskBadge';
import EmptyState from '@/components/EmptyState';
import { SkeletonTable } from '@/components/Loading';

import { useAsync } from '@/lib/useAsync';
import { getTaxpayers, type TaxpayerQuery } from '@/lib/api';
import { compactInr, formatDate } from '@/lib/format';

import type {
  TaxpayerSummary,
  TaxpayerSortKey,
  RiskTier,
} from '@shared/types';

/* ------------------------------------------------------------------ *
 * Local constants
 * ------------------------------------------------------------------ */

const RISK_TIERS: RiskTier[] = ['High', 'Medium', 'Low'];
const PAGE_SIZES = [10, 20, 50] as const;
const DEFAULT_PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

type SortDir = 'asc' | 'desc';

/** Sortable column definitions for the results grid. */
interface SortableCol {
  key: TaxpayerSortKey;
  label: string;
  /** Default direction when a column is freshly selected. */
  defaultDir: SortDir;
}

const SORTABLE: Record<TaxpayerSortKey, SortableCol> = {
  legalName: { key: 'legalName', label: 'Firm', defaultDir: 'asc' },
  turnover: { key: 'turnover', label: 'Turnover band', defaultDir: 'desc' },
  registrationDate: {
    key: 'registrationDate',
    label: 'Registered',
    defaultDir: 'desc',
  },
  riskScore: { key: 'riskScore', label: 'Risk', defaultDir: 'desc' },
  revenueAtRisk: {
    key: 'revenueAtRisk',
    label: 'Revenue at risk',
    defaultDir: 'desc',
  },
};

/* ------------------------------------------------------------------ *
 * Small presentational helpers
 * ------------------------------------------------------------------ */

interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  allLabel: string;
}

/** Labelled native <select> styled as a govtech filter control. */
function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: FilterSelectProps) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm transition hover:border-slate-300 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20"
      >
        <option value="">{allLabel}</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </label>
  );
}

interface SortHeaderProps {
  col: SortableCol;
  activeKey: TaxpayerSortKey;
  activeDir: SortDir;
  onSort: (key: TaxpayerSortKey) => void;
  align?: 'left' | 'right';
  className?: string;
}

/** Clickable, sort-aware table header cell with a direction indicator. */
function SortHeader({
  col,
  activeKey,
  activeDir,
  onSort,
  align = 'left',
  className,
}: SortHeaderProps) {
  const active = activeKey === col.key;
  return (
    <th
      scope="col"
      aria-sort={active ? (activeDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={clsx(
        'whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onSort(col.key)}
        className={clsx(
          'group inline-flex items-center gap-1 rounded transition hover:text-govdeep focus:outline-none focus-visible:ring-2 focus-visible:ring-govblue/30',
          align === 'right' && 'flex-row-reverse',
          active && 'text-govdeep',
        )}
      >
        <span>{col.label}</span>
        {active ? (
          activeDir === 'asc' ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )
        ) : (
          <ChevronsUpDown className="h-3.5 w-3.5 text-slate-300 transition group-hover:text-slate-400" />
        )}
      </button>
    </th>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

/**
 * Taxpayer Explorer — searchable, filterable, sortable, paginated grid of every
 * registered firm. Server-side filtering/sorting/pagination via getTaxpayers();
 * facet arrays from the response drive the filter dropdowns.
 */
export default function TaxpayerExplorer() {
  const navigate = useNavigate();

  // Raw text in the search box; debounced into `search` which feeds the query.
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [sector, setSector] = useState('');
  const [location, setLocation] = useState('');
  const [risk, setRisk] = useState('');
  const [status, setStatus] = useState('');

  const [sort, setSort] = useState<TaxpayerSortKey>('riskScore');
  const [dir, setDir] = useState<SortDir>('desc');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  // Debounce the search box; resets to page 1 whenever the committed term moves.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Any change to a filter / search / page-size resets to the first page.
  useEffect(() => {
    setPage(1);
  }, [search, sector, location, risk, status, pageSize]);

  const query: TaxpayerQuery = useMemo(
    () => ({
      search: search || undefined,
      sector: sector || undefined,
      location: location || undefined,
      risk: risk || undefined,
      status: status || undefined,
      sort,
      dir,
      page,
      pageSize,
    }),
    [search, sector, location, risk, status, sort, dir, page, pageSize],
  );

  const { data, loading, error, reload } = useAsync(
    () => getTaxpayers(query),
    [search, sector, location, risk, status, sort, dir, page, pageSize],
  );

  // Keep the last good facet arrays so filter dropdowns don't flicker/empty
  // during refetches (the API returns the same facets on every call).
  const facetsRef = useRef<{
    sectors: string[];
    locations: string[];
    statuses: string[];
  }>({ sectors: [], locations: [], statuses: [] });
  if (data) {
    facetsRef.current = {
      sectors: data.sectors,
      locations: data.locations,
      statuses: data.statuses,
    };
  }
  const facets = facetsRef.current;

  const items: TaxpayerSummary[] = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? page;

  const activeFilterCount =
    (search ? 1 : 0) +
    (sector ? 1 : 0) +
    (location ? 1 : 0) +
    (risk ? 1 : 0) +
    (status ? 1 : 0);
  const hasFilters = activeFilterCount > 0;

  function handleSort(key: TaxpayerSortKey) {
    if (key === sort) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(key);
      setDir(SORTABLE[key].defaultDir);
    }
  }

  function clearFilters() {
    setSearchInput('');
    setSearch('');
    setSector('');
    setLocation('');
    setRisk('');
    setStatus('');
  }

  // Window of visible rows: "X–Y of Z firms".
  const fromRow = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const toRow = Math.min(currentPage * pageSize, total);

  return (
    <>
      <PageHeader
        title="Taxpayer Explorer"
        subtitle="Search, filter and triage Uttarakhand SGST registrations by fraud-risk signal"
        icon={<Building2 className="h-5 w-5" />}
        actions={
          <span className="hidden rounded-full bg-govblue/10 px-3 py-1.5 text-xs font-semibold text-govdeep sm:inline-flex">
            {total.toLocaleString('en-IN')} firms in register
          </span>
        }
      />

      {/* Search + filter controls */}
      <Card className="mb-5" bodyClassName="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          {/* Search box */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by legal name, trade name or GSTIN (e.g. 05ABCDE1234F1Z…)"
              aria-label="Search taxpayers"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-800 shadow-sm transition placeholder:text-slate-400 hover:border-slate-300 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {/* Filter dropdowns */}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <FilterSelect
              label="Sector"
              value={sector}
              onChange={setSector}
              options={facets.sectors}
              allLabel="All sectors"
            />
            <FilterSelect
              label="Location"
              value={location}
              onChange={setLocation}
              options={facets.locations}
              allLabel="All locations"
            />
            <FilterSelect
              label="Risk tier"
              value={risk}
              onChange={setRisk}
              options={RISK_TIERS}
              allLabel="All risk tiers"
            />
            <FilterSelect
              label="Filing status"
              value={status}
              onChange={setStatus}
              options={facets.statuses}
              allLabel="All filing statuses"
            />
            <div className="flex flex-col gap-1">
              <span className="sr-only">Clear</span>
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasFilters}
                className={clsx(
                  'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition',
                  hasFilters
                    ? 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    : 'cursor-not-allowed border-slate-100 text-slate-300',
                )}
              >
                <X className="h-4 w-4" />
                Clear filters
              </button>
            </div>
          </div>

          {/* Active filter summary */}
          {hasFilters ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Filter className="h-3.5 w-3.5" />
                Active filters
              </span>
              {search ? (
                <FilterChip
                  label={`Search: “${search}”`}
                  onClear={() => {
                    setSearchInput('');
                    setSearch('');
                  }}
                />
              ) : null}
              {sector ? (
                <FilterChip label={sector} onClear={() => setSector('')} />
              ) : null}
              {location ? (
                <FilterChip label={location} onClear={() => setLocation('')} />
              ) : null}
              {risk ? (
                <FilterChip label={`${risk} risk`} onClear={() => setRisk('')} />
              ) : null}
              {status ? (
                <FilterChip label={status} onClear={() => setStatus('')} />
              ) : null}
            </div>
          ) : null}
        </div>
      </Card>

      {/* Results */}
      {loading && !data ? (
        <SkeletonTable rows={pageSize > 10 ? 10 : pageSize} cols={9} />
      ) : error ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-amber-500" />}
          title="Could not load taxpayers"
          message={error}
          action={
            <button
              type="button"
              onClick={reload}
              className="rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep"
            >
              Retry
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-6 w-6 text-slate-400" />}
          title="No matching firms"
          message={
            hasFilters
              ? 'No registrations match your current search and filters. Try widening the criteria.'
              : 'The register returned no firms.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep"
              >
                <X className="h-4 w-4" />
                Clear filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
          <div
            className={clsx(
              'overflow-x-auto transition-opacity',
              loading && 'pointer-events-none opacity-60',
            )}
          >
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
                <tr className="border-b border-slate-200">
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    GSTIN
                  </th>
                  <SortHeader
                    col={SORTABLE.legalName}
                    activeKey={sort}
                    activeDir={dir}
                    onSort={handleSort}
                  />
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Location
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Sector
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Filing
                  </th>
                  <SortHeader
                    col={SORTABLE.turnover}
                    activeKey={sort}
                    activeDir={dir}
                    onSort={handleSort}
                  />
                  <SortHeader
                    col={SORTABLE.registrationDate}
                    activeKey={sort}
                    activeDir={dir}
                    onSort={handleSort}
                  />
                  <SortHeader
                    col={SORTABLE.riskScore}
                    activeKey={sort}
                    activeDir={dir}
                    onSort={handleSort}
                  />
                  <SortHeader
                    col={SORTABLE.revenueAtRisk}
                    activeKey={sort}
                    activeDir={dir}
                    onSort={handleSort}
                    align="right"
                    className="text-right"
                  />
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <TaxpayerRow
                    key={t.gstin}
                    t={t}
                    onOpen={() => navigate(`/taxpayers/${encodeURIComponent(t.gstin)}`)}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination footer */}
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-3 sm:flex-row">
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span>
                Showing{' '}
                <span className="font-semibold text-slate-700">
                  {fromRow.toLocaleString('en-IN')}–{toRow.toLocaleString('en-IN')}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-700">
                  {total.toLocaleString('en-IN')}
                </span>{' '}
                firms
              </span>
              <label className="flex items-center gap-1.5">
                <span className="hidden sm:inline">Rows</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="Rows per page"
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 transition hover:border-slate-300 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20"
                >
                  {PAGE_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <span className="px-1 text-xs text-slate-500">
                Page{' '}
                <span className="font-semibold text-slate-700">{currentPage}</span>{' '}
                of{' '}
                <span className="font-semibold text-slate-700">
                  {Math.max(1, totalPages)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Row + chip subcomponents
 * ------------------------------------------------------------------ */

interface FilterChipProps {
  label: string;
  onClear: () => void;
}

function FilterChip({ label, onClear }: FilterChipProps) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-2.5 pr-1 text-xs font-medium text-slate-600">
      {label}
      <button
        type="button"
        onClick={onClear}
        aria-label={`Remove filter ${label}`}
        className="rounded-full p-0.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-600"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

interface TaxpayerRowProps {
  t: TaxpayerSummary;
  onOpen: () => void;
}

function TaxpayerRow({ t, onOpen }: TaxpayerRowProps) {
  const topFactor = t.topFactors[0];
  return (
    <tr
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      tabIndex={0}
      role="link"
      aria-label={`Open profile for ${t.legalName}`}
      className="cursor-pointer border-b border-slate-50 transition last:border-0 hover:bg-govblue/[0.035] focus:bg-govblue/[0.05] focus:outline-none"
    >
      <td className="whitespace-nowrap px-4 py-3 align-top">
        <span className="font-mono text-xs text-slate-500">{t.gstin}</span>
      </td>

      <td className="px-4 py-3 align-top">
        <div className="font-semibold text-govdeep">{t.legalName}</div>
        <div className="text-xs text-slate-500">{t.tradeName}</div>
        {t.primaryCommodity ? (
          <div
            className="mt-0.5 flex max-w-[16rem] items-center gap-1 truncate text-[11px] text-slate-400"
            title={t.primaryCommodity}
          >
            <Boxes className="h-3 w-3 shrink-0" />
            <span className="truncate">{t.primaryCommodity}</span>
          </div>
        ) : null}
      </td>

      <td className="whitespace-nowrap px-4 py-3 align-top text-slate-600">
        {t.location}
      </td>

      <td className="px-4 py-3 align-top text-slate-600">{t.sector}</td>

      <td className="whitespace-nowrap px-4 py-3 align-top">
        <span
          className={clsx(
            'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1',
            t.filingStatus === 'Regular'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
              : t.filingStatus === 'Irregular'
                ? 'bg-amber-50 text-amber-700 ring-amber-200'
                : 'bg-red-50 text-red-700 ring-red-200',
          )}
        >
          {t.filingStatus}
        </span>
        {t.registrationStatus && t.registrationStatus !== 'Active' ? (
          <div
            className={clsx(
              'mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1',
              t.registrationStatus === 'Suspended'
                ? 'bg-amber-100 text-amber-800 ring-amber-200'
                : 'bg-red-100 text-red-800 ring-red-200',
            )}
            title={`GSTIN registration ${t.registrationStatus}`}
          >
            {t.registrationStatus}
          </div>
        ) : null}
      </td>

      <td className="whitespace-nowrap px-4 py-3 align-top text-slate-600">
        {t.turnoverBand}
      </td>

      <td className="whitespace-nowrap px-4 py-3 align-top text-slate-500">
        {formatDate(t.registrationDate)}
      </td>

      <td className="px-4 py-3 align-top">
        <RiskBadge tier={t.riskTier} score={t.riskScore} size="sm" />
        {topFactor ? (
          <div
            className="mt-1 max-w-[14rem] truncate text-[11px] text-slate-400"
            title={topFactor.detail}
          >
            {topFactor.label}
          </div>
        ) : null}
      </td>

      <td className="whitespace-nowrap px-4 py-3 align-top text-right">
        {t.flagged && t.revenueAtRisk > 0 ? (
          <span className="font-semibold text-red-600">
            {compactInr(t.revenueAtRisk)}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </td>
    </tr>
  );
}
