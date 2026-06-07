import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  IndianRupee,
  CheckCircle2,
  Briefcase,
  Activity,
  RefreshCw,
  ArrowUpRight,
  AlertTriangle,
  TriangleAlert,
} from 'lucide-react';

import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import KpiTile from '@/components/KpiTile';
import RiskBadge from '@/components/RiskBadge';
import EmptyState from '@/components/EmptyState';
import { Shimmer, SkeletonTable } from '@/components/Loading';
import { useAsync } from '@/lib/useAsync';
import { getSummary, getAlerts } from '@/lib/api';
import { compactInr, numberGroup, timeAgo } from '@/lib/format';
import {
  BRAND,
  riskColor,
  riskHex,
  severityColor,
} from '@/lib/theme';
import type {
  KpiSummary,
  Alert,
  AlertSeverity,
  RiskTier,
  SectorRisk,
  RiskTrendPoint,
} from '@shared/types';

/* ------------------------------------------------------------------ *
 * As-of reference (fixed demo date) for relative alert timestamps.
 * Matches the server's deterministic as-of date in CONTRACT.md.
 * ------------------------------------------------------------------ */
const AS_OF = '2026-06-07T18:30:00+05:30';

/* ------------------------------------------------------------------ *
 * Chart tooltips (₹ Cr formatting)
 * ------------------------------------------------------------------ */

function TrendTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="mb-1 text-xs font-semibold text-slate-700">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 text-xs">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: p.color }}
          />
          <span className="text-slate-500">{p.name}:</span>
          <span className="font-semibold text-slate-800">
            ₹{Number(p.value).toFixed(2)} Cr
          </span>
        </p>
      ))}
    </div>
  );
}

function SectorTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((s, p) => s + Number(p.value ?? 0), 0);
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="mb-1 text-xs font-semibold text-slate-700">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 text-xs">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: p.color }}
          />
          <span className="text-slate-500">{p.name}:</span>
          <span className="font-semibold text-slate-800">
            {numberGroup(Number(p.value))}
          </span>
        </p>
      ))}
      <p className="mt-1 border-t border-slate-100 pt-1 text-[11px] text-slate-500">
        Total firms: {numberGroup(total)}
      </p>
    </div>
  );
}

function DonutTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0];
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="flex items-center gap-2 text-xs">
        <span
          className="inline-block h-2 w-2 rounded-full"
          style={{ backgroundColor: p.color }}
        />
        <span className="font-semibold text-slate-800">{p.name}</span>
        <span className="text-slate-500">·</span>
        <span className="font-semibold text-slate-800">
          {numberGroup(Number(p.value))} firms
        </span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * KPI row
 * ------------------------------------------------------------------ */

function KpiSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-card"
        >
          <Shimmer className="h-3 w-2/3" />
          <Shimmer className="mt-4 h-8 w-1/2" />
          <Shimmer className="mt-3 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

function KpiRow({ s }: { s: KpiSummary }) {
  const flaggedShare =
    s.totalTaxpayers > 0
      ? ((s.highRiskCount + s.mediumRiskCount) / s.totalTaxpayers) * 100
      : 0;
  const recoveryRate =
    s.revenueAtRiskCr > 0
      ? (s.recoveredToDateCr / s.revenueAtRiskCr) * 100
      : 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <KpiTile
        label="Registered Taxpayers"
        value={numberGroup(s.totalTaxpayers)}
        sub="Active UK SGST registrations"
        icon={<Users className="h-5 w-5" />}
        accent="blue"
      />
      <KpiTile
        label="High-Risk Entities"
        value={numberGroup(s.highRiskCount)}
        sub={`${flaggedShare.toFixed(1)}% of base flagged`}
        icon={<ShieldAlert className="h-5 w-5" />}
        accent="red"
        trend={{ value: `${numberGroup(s.mediumRiskCount)} medium`, up: true }}
      />
      {/* Hero tile — revenue at risk */}
      <div className="relative overflow-hidden rounded-2xl border border-red-200 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg sm:col-span-2 xl:col-span-1">
        <span className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-red-500 to-amber-500" />
        <div className="flex items-start justify-between gap-3">
          <p className="stat-label text-red-700/80">Revenue at Risk Identified</p>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
            <IndianRupee className="h-5 w-5" />
          </span>
        </div>
        <p className="mt-2 text-3xl font-extrabold tracking-tight text-red-700 sm:text-[2.1rem]">
          {compactInr(s.revenueAtRiskCr * 1e7)}
        </p>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          Across {numberGroup(s.highRiskCount + s.mediumRiskCount)} flagged firms
        </p>
      </div>
      <KpiTile
        label="Recovered to Date"
        value={compactInr(s.recoveredToDateCr * 1e7)}
        sub={`${recoveryRate.toFixed(1)}% of identified exposure`}
        icon={<CheckCircle2 className="h-5 w-5" />}
        accent="emerald"
        trend={{ value: `${recoveryRate.toFixed(1)}% recovered`, up: true }}
      />
      <KpiTile
        label="Active Investigation Cases"
        value={numberGroup(s.activeCases)}
        sub={`${numberGroup(s.openInvestigations)} open investigations`}
        icon={<Briefcase className="h-5 w-5" />}
        accent="amber"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Trend chart
 * ------------------------------------------------------------------ */

function TrendChart({ data }: { data: RiskTrendPoint[] }) {
  const rows = data.map((p) => ({
    label: p.label,
    Identified: p.identifiedCr,
    Recovered: p.recoveredCr,
  }));
  return (
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart
        data={rows}
        margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
      >
        <defs>
          <linearGradient id="gradIdentified" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={BRAND.red} stopOpacity={0.32} />
            <stop offset="95%" stopColor={BRAND.red} stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="gradRecovered" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={BRAND.teal} stopOpacity={0.3} />
            <stop offset="95%" stopColor={BRAND.teal} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={BRAND.slate100} vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: BRAND.slate500 }}
          axisLine={{ stroke: BRAND.slate300 }}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: BRAND.slate500 }}
          axisLine={false}
          tickLine={false}
          width={48}
          tickFormatter={(v: number) => `₹${v} Cr`}
        />
        <Tooltip content={<TrendTooltip />} />
        <Legend
          iconType="circle"
          wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
        />
        <Area
          type="monotone"
          dataKey="Identified"
          name="Revenue at Risk Identified"
          stroke={BRAND.red}
          strokeWidth={2.5}
          fill="url(#gradIdentified)"
          activeDot={{ r: 4 }}
        />
        <Area
          type="monotone"
          dataKey="Recovered"
          name="Recovered"
          stroke={BRAND.teal}
          strokeWidth={2.5}
          fill="url(#gradRecovered)"
          activeDot={{ r: 4 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------ *
 * Sector risk stacked bar
 * ------------------------------------------------------------------ */

function shortSector(s: string): string {
  const map: Record<string, string> = {
    Pharmaceuticals: 'Pharma',
    'Auto Components': 'Auto',
    FMCG: 'FMCG',
    Packaging: 'Packaging',
    Electronics: 'Electronics',
    'Hospitality/Hotels': 'Hotels',
    'Real Estate': 'Realty',
    'Timber/Wood': 'Timber',
    'Transport/Logistics': 'Transport',
    Trading: 'Trading',
  };
  return map[s] ?? s;
}

function SectorChart({ data }: { data: SectorRisk[] }) {
  const rows = data.map((d) => ({
    sector: shortSector(d.sector),
    fullSector: d.sector,
    High: d.high,
    Medium: d.medium,
    Low: d.low,
  }));
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={BRAND.slate100} vertical={false} />
        <XAxis
          dataKey="sector"
          tick={{ fontSize: 10, fill: BRAND.slate500 }}
          axisLine={{ stroke: BRAND.slate300 }}
          tickLine={false}
          interval={0}
          angle={-25}
          textAnchor="end"
          height={56}
        />
        <YAxis
          tick={{ fontSize: 11, fill: BRAND.slate500 }}
          axisLine={false}
          tickLine={false}
          width={32}
          allowDecimals={false}
        />
        <Tooltip content={<SectorTooltip />} cursor={{ fill: BRAND.slate50 }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 4 }} />
        <Bar dataKey="High" stackId="a" fill={riskColor('High')} radius={[0, 0, 0, 0]} />
        <Bar dataKey="Medium" stackId="a" fill={riskColor('Medium')} />
        <Bar dataKey="Low" stackId="a" fill={riskColor('Low')} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------ *
 * Risk distribution donut
 * ------------------------------------------------------------------ */

function DonutChart({
  data,
}: {
  data: { tier: RiskTier; count: number }[];
}) {
  const total = data.reduce((s, d) => s + d.count, 0);
  const rows = data.map((d) => ({ name: d.tier, value: d.count }));
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={260}>
        <PieChart>
          <Pie
            data={rows}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={66}
            outerRadius={96}
            paddingAngle={2}
            stroke="none"
          >
            {rows.map((r) => (
              <Cell key={r.name} fill={riskHex(r.name as RiskTier)} />
            ))}
          </Pie>
          <Tooltip content={<DonutTooltip />} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-x-0 top-[96px] flex flex-col items-center">
        <span className="text-2xl font-bold text-slate-900">
          {numberGroup(total)}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
          Taxpayers
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Latest alerts feed
 * ------------------------------------------------------------------ */

function severityBg(sev: AlertSeverity): string {
  switch (sev) {
    case 'Critical':
      return 'bg-red-50 text-red-700 ring-red-200';
    case 'High':
      return 'bg-amber-50 text-amber-700 ring-amber-200';
    case 'Medium':
      return 'bg-teal/10 text-teal ring-teal/20';
    default:
      return 'bg-slate-100 text-slate-600 ring-slate-200';
  }
}

function AlertsFeed({ alerts }: { alerts: Alert[] }) {
  if (alerts.length === 0) {
    return (
      <EmptyState
        icon={<Activity className="h-6 w-6" />}
        title="No active alerts"
        message="The risk engine has not surfaced any new anomalies in the current window."
      />
    );
  }
  return (
    <ul className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
      {alerts.map((a, i) => (
        <li
          key={a.id}
          className="alert-enter group flex gap-3 rounded-xl border border-slate-100 bg-white p-3 transition hover:border-slate-200 hover:bg-slate-50"
          style={{ animationDelay: `${Math.min(i, 12) * 45}ms` }}
        >
          <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0">
            {(a.severity === 'Critical' || a.severity === 'High') && (
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
                style={{ backgroundColor: severityColor(a.severity) }}
              />
            )}
            <span
              className="relative inline-flex h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: severityColor(a.severity) }}
            />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-slate-800">
                {a.entityName}
              </p>
              <span className="shrink-0 text-[11px] font-medium text-slate-400">
                {timeAgo(a.timestamp, AS_OF)}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
              {a.message}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ' +
                  severityBg(a.severity)
                }
              >
                {a.severity}
              </span>
              <span className="truncate text-[11px] text-slate-400">{a.type}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ *
 * Top-5 high-risk entities table
 * ------------------------------------------------------------------ */

function TopEntitiesTable({
  rows,
  onOpen,
}: {
  rows: KpiSummary['topEntities'];
  onOpen: (gstin: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="No high-risk entities"
        message="No firms currently breach the high-risk threshold."
      />
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <th className="px-3 py-2.5">#</th>
            <th className="px-3 py-2.5">Entity</th>
            <th className="px-3 py-2.5">Location · Sector</th>
            <th className="px-3 py-2.5">Risk</th>
            <th className="px-3 py-2.5">Top Factor</th>
            <th className="px-3 py-2.5 text-right">Revenue at Risk</th>
            <th className="px-3 py-2.5" aria-label="open" />
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => (
            <tr
              key={e.gstin}
              onClick={() => onOpen(e.gstin)}
              role="button"
              tabIndex={0}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onOpen(e.gstin);
                }
              }}
              className="group cursor-pointer border-b border-slate-50 transition last:border-0 hover:bg-slate-50"
            >
              <td className="px-3 py-3">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: riskHex(e.riskTier) }}
                >
                  {i + 1}
                </span>
              </td>
              <td className="px-3 py-3">
                <p className="font-semibold text-slate-800">{e.tradeName}</p>
                <p className="text-[11px] text-slate-400">{e.legalName}</p>
              </td>
              <td className="px-3 py-3">
                <p className="text-slate-700">{e.location}</p>
                <p className="text-[11px] text-slate-400">{e.sector}</p>
              </td>
              <td className="px-3 py-3">
                <RiskBadge tier={e.riskTier} score={e.riskScore} size="sm" />
              </td>
              <td className="px-3 py-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <TriangleAlert
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: riskHex(e.riskTier) }}
                  />
                  <span className="line-clamp-1 max-w-[180px]">
                    {e.topFactors[0]?.label ?? '—'}
                  </span>
                </span>
              </td>
              <td className="px-3 py-3 text-right">
                <span className="font-semibold text-red-700">
                  {compactInr(e.revenueAtRisk)}
                </span>
              </td>
              <td className="px-3 py-3 text-right">
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-teal" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function Dashboard() {
  const navigate = useNavigate();
  const summary = useAsync<KpiSummary>(() => getSummary(), []);
  const alertsRes = useAsync(() => getAlerts(), []);

  const s = summary.data;

  const sortedAlerts = useMemo(() => {
    const list = alertsRes.data?.alerts ?? [];
    return [...list].sort(
      (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
    );
  }, [alertsRes.data]);

  const refreshedSub = s?.lastRefreshed
    ? `Risk model refreshed ${timeAgo(s.lastRefreshed, AS_OF)} · as on 07 Jun 2026`
    : 'Live revenue-at-risk intelligence across Uttarakhand SGST registrations';

  const reloadAll = () => {
    summary.reload();
    alertsRes.reload();
  };

  return (
    <>
      {/* Scoped entrance animation for the alert feed (page-local only). */}
      <style>{`
        @keyframes alertEnter {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .alert-enter {
          opacity: 0;
          animation: alertEnter 0.4s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }
      `}</style>

      <PageHeader
        title="Command Dashboard"
        subtitle={refreshedSub}
        icon={<LayoutDashboard className="h-5 w-5" />}
        actions={
          <button
            type="button"
            onClick={reloadAll}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-soft transition hover:border-teal/40 hover:text-teal"
          >
            <RefreshCw
              className={
                'h-4 w-4 ' +
                (summary.loading || alertsRes.loading ? 'animate-spin' : '')
              }
            />
            Refresh
          </button>
        }
      />

      {/* KPI ROW */}
      {summary.loading && !s ? (
        <KpiSkeleton />
      ) : summary.error && !s ? (
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-red-500" />}
          title="Unable to load intelligence summary"
          message={summary.error}
          action={
            <button
              type="button"
              onClick={() => summary.reload()}
              className="inline-flex items-center gap-2 rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white transition hover:bg-govdeep"
            >
              <RefreshCw className="h-4 w-4" /> Retry
            </button>
          }
        />
      ) : s ? (
        <KpiRow s={s} />
      ) : null}

      {/* TREND CHART (full width) */}
      <div className="mt-6">
        <Card
          title="Revenue at Risk vs Recovered — Trailing 12 Months"
          subtitle="Monthly exposure identified by the risk engine against amounts recovered (₹ crore)"
        >
          {summary.loading && !s ? (
            <Shimmer className="h-[320px] w-full" />
          ) : s && s.riskTrend.length > 0 ? (
            <TrendChart data={s.riskTrend} />
          ) : (
            <EmptyState title="No trend data available" />
          )}
        </Card>
      </div>

      {/* SECTOR + DONUT */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Sector-wise Risk Concentration"
          subtitle="High / Medium / Low risk firm counts per industry sector"
        >
          {summary.loading && !s ? (
            <Shimmer className="h-[300px] w-full" />
          ) : s && s.sectorRisk.length > 0 ? (
            <SectorChart data={s.sectorRisk} />
          ) : (
            <EmptyState title="No sector data available" />
          )}
        </Card>

        <Card
          title="Risk Distribution"
          subtitle="Registered taxpayers by risk tier"
        >
          {summary.loading && !s ? (
            <div className="flex h-[260px] items-center justify-center">
              <Shimmer className="h-44 w-44 rounded-full" />
            </div>
          ) : s && s.riskDistribution.length > 0 ? (
            <DonutChart data={s.riskDistribution} />
          ) : (
            <EmptyState title="No distribution data available" />
          )}
        </Card>
      </div>

      {/* TOP ENTITIES + ALERTS */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Top 5 High-Risk Entities"
          subtitle="Highest-scoring firms by the AI risk model — click a row to open the 360° profile"
        >
          {summary.loading && !s ? (
            <SkeletonTable rows={5} cols={6} className="border-0 shadow-none" />
          ) : summary.error && !s ? (
            <EmptyState
              icon={<ShieldAlert className="h-6 w-6 text-red-500" />}
              title="Unable to load high-risk entities"
              message={summary.error}
            />
          ) : s ? (
            <TopEntitiesTable
              rows={s.topEntities}
              onOpen={(gstin) => navigate(`/taxpayers/${gstin}`)}
            />
          ) : null}
        </Card>

        <Card
          title="Latest Alerts"
          subtitle="Real-time anomalies from the risk engine"
          actions={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 ring-1 ring-emerald-200">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live
            </span>
          }
        >
          {alertsRes.loading && !alertsRes.data ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Shimmer className="mt-1 h-2.5 w-2.5 rounded-full" />
                  <div className="flex-1">
                    <Shimmer className="h-3.5 w-1/2" />
                    <Shimmer className="mt-2 h-3 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : alertsRes.error && !alertsRes.data ? (
            <EmptyState
              icon={<Activity className="h-6 w-6 text-red-500" />}
              title="Unable to load alerts"
              message={alertsRes.error}
              action={
                <button
                  type="button"
                  onClick={() => alertsRes.reload()}
                  className="inline-flex items-center gap-2 rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white transition hover:bg-govdeep"
                >
                  <RefreshCw className="h-4 w-4" /> Retry
                </button>
              }
            />
          ) : (
            <AlertsFeed alerts={sortedAlerts} />
          )}
        </Card>
      </div>
    </>
  );
}
