import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Building2,
  ArrowLeft,
  FileText,
  ShieldAlert,
  AlertTriangle,
  Network as NetworkIcon,
  FolderPlus,
  CheckCircle2,
  Mail,
  MapPin,
  CalendarDays,
  Users,
  Fingerprint,
  Briefcase,
  X,
  ExternalLink,
  Scale,
  Layers,
  Landmark,
  Boxes,
  Percent,
  ShieldCheck,
  Ban,
} from 'lucide-react';

import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import RiskGauge from '@/components/RiskGauge';
import RiskBadge from '@/components/RiskBadge';
import EmptyState from '@/components/EmptyState';
import { Shimmer, SkeletonCard } from '@/components/Loading';

import { useAsync } from '@/lib/useAsync';
import { getTaxpayer } from '@/lib/api';
import { inr, compactInr, formatDate, pct } from '@/lib/format';
import { BRAND, riskColor } from '@/lib/theme';

import type {
  TaxpayerDetail,
  MonthlyReturn,
  RiskFactor,
  LinkedEntity,
} from '@shared/types';

/* ------------------------------------------------------------------ *
 * Tooltip helpers (₹ formatting)
 * ------------------------------------------------------------------ */

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
}
interface ChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadEntry[];
}

function RupeeTooltip({ active, label, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <p className="mb-1 font-semibold text-slate-700">{label}</p>
      <ul className="space-y-1">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: p.color ?? BRAND.slate500 }}
            />
            <span className="text-slate-500">{p.name}</span>
            <span className="ml-auto font-semibold text-slate-800">
              {typeof p.value === 'number' ? inr(p.value) : String(p.value ?? '—')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Small presentational atoms
 * ------------------------------------------------------------------ */

function MetaRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <div className="text-sm font-medium text-slate-800">{children}</div>
      </div>
    </div>
  );
}

/** GST registration-status pill (Active / Suspended / Cancelled). */
function RegStatusPill({ status }: { status: TaxpayerDetail['registrationStatus'] }) {
  const cfg =
    status === 'Active'
      ? { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', icon: <ShieldCheck className="h-3 w-3" /> }
      : status === 'Suspended'
        ? { cls: 'bg-amber-50 text-amber-700 ring-amber-200', icon: <AlertTriangle className="h-3 w-3" /> }
        : { cls: 'bg-red-50 text-red-700 ring-red-200', icon: <Ban className="h-3 w-3" /> };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${cfg.cls}`}
      title={`GSTIN registration status: ${status}`}
    >
      {cfg.icon}
      {status}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * GST registration profile (mirrors the GST portal "Search Taxpayer" view)
 * ------------------------------------------------------------------ */

function GstProfilePanel({ detail }: { detail: TaxpayerDetail }) {
  const commodities = Array.isArray(detail.commodities) ? detail.commodities : [];
  const nature =
    Array.isArray(detail.natureOfBusiness) && detail.natureOfBusiness.length > 0
      ? detail.natureOfBusiness
      : ['—'];
  return (
    <Card
      title="GST registration profile"
      subtitle="Registration particulars as held on the GST common portal"
      actions={
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
          <Fingerprint className="h-3 w-3" />
          GSTIN {detail.gstin}
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetaRow icon={<Scale className="h-4 w-4" />} label="Constitution of Business">
          {detail.constitution}
        </MetaRow>
        <MetaRow icon={<Layers className="h-4 w-4" />} label="Taxpayer Type">
          {detail.taxpayerType}
        </MetaRow>
        <MetaRow icon={<ShieldCheck className="h-4 w-4" />} label="GSTIN Status">
          <RegStatusPill status={detail.registrationStatus} />
        </MetaRow>
        <MetaRow icon={<Percent className="h-4 w-4" />} label="Headline GST Rate">
          {detail.gstRate}% <span className="text-xs font-normal text-slate-400">(primary commodity)</span>
        </MetaRow>
        <MetaRow icon={<MapPin className="h-4 w-4" />} label="State Jurisdiction">
          <span className="font-normal text-slate-600">{detail.jurisdiction?.state ?? '—'}</span>
        </MetaRow>
        <MetaRow icon={<Landmark className="h-4 w-4" />} label="Centre Jurisdiction">
          <span className="font-normal text-slate-600">{detail.jurisdiction?.centre ?? '—'}</span>
        </MetaRow>
        <div className="sm:col-span-2 xl:col-span-3">
          <MetaRow icon={<Briefcase className="h-4 w-4" />} label="Nature of Business Activities">
            <div className="mt-1 flex flex-wrap gap-1.5">
              {nature.map((n, i) => (
                <span
                  key={i}
                  className="inline-flex items-center rounded-full bg-govblue/5 px-2 py-0.5 text-[11px] font-medium text-govblue ring-1 ring-govblue/10"
                >
                  {n}
                </span>
              ))}
            </div>
          </MetaRow>
        </div>
      </div>

      {/* Goods / services dealt in (HSN / SAC) */}
      <div className="mt-6">
        <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          <Boxes className="h-3.5 w-3.5" />
          Goods &amp; Services dealt in (HSN / SAC)
        </div>
        {commodities.length === 0 ? (
          <p className="text-sm text-slate-400">No commodity classification on record.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Code</th>
                  <th className="px-3 py-2 text-left font-semibold">Type</th>
                  <th className="px-3 py-2 text-left font-semibold">Description</th>
                  <th className="px-3 py-2 text-right font-semibold">GST Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commodities.map((c, i) => (
                  <tr key={`${c.hsn}-${i}`} className="transition hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-mono font-semibold text-slate-700">{c.hsn}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          c.service
                            ? 'bg-teal/10 text-teal'
                            : 'bg-govblue/10 text-govblue'
                        }`}
                      >
                        {c.service ? 'SAC' : 'HSN'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{c.description}</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-700">{c.rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Loading skeleton
 * ------------------------------------------------------------------ */

function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-3">
            <Shimmer className="h-7 w-2/3" />
            <Shimmer className="h-4 w-1/3" />
            <div className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Shimmer key={i} className="h-10 w-full" />
              ))}
            </div>
          </div>
          <Shimmer className="h-32 w-40 shrink-0 rounded-2xl" />
        </div>
      </Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SkeletonCard className="h-80" />
        <SkeletonCard className="h-80" />
      </div>
      <SkeletonCard className="h-72" />
    </div>
  );
}

/* ================================================================== *
 * Page
 * ================================================================== */

export default function EntityProfile() {
  const { gstin = '' } = useParams<{ gstin: string }>();
  const { data, loading, error, reload } = useAsync<TaxpayerDetail>(
    () => getTaxpayer(gstin),
    [gstin],
  );

  return (
    <>
      <PageHeader
        title="Entity 360° Profile"
        subtitle="Explainable AI risk breakdown, filing history and linkage analysis"
        icon={<Building2 className="h-5 w-5" />}
        actions={
          <Link
            to="/taxpayers"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-govblue/30 hover:text-govblue"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Explorer
          </Link>
        }
      />

      {loading ? (
        <ProfileSkeleton />
      ) : error ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-amber-500" />}
          title="Could not load this entity"
          message={
            error +
            ' — the GSTIN may be unknown or the intelligence service is unreachable.'
          }
          action={
            <div className="flex items-center gap-2">
              <button
                onClick={reload}
                className="rounded-xl bg-govblue px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep"
              >
                Retry
              </button>
              <Link
                to="/taxpayers"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition hover:text-govblue"
              >
                Back to Explorer
              </Link>
            </div>
          }
        />
      ) : !data ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="Entity not found"
          message={`No registration matches GSTIN ${gstin || '(none provided)'} in the demo dataset.`}
          action={
            <Link
              to="/taxpayers"
              className="inline-flex items-center gap-1.5 rounded-xl bg-govblue px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Explorer
            </Link>
          }
        />
      ) : (
        <ProfileBody detail={data} />
      )}
    </>
  );
}

/* ================================================================== *
 * Profile body (data guaranteed present)
 * ================================================================== */

function ProfileBody({ detail }: { detail: TaxpayerDetail }) {
  const [caseDrafted, setCaseDrafted] = useState(false);

  const monthly = useMemo<MonthlyReturn[]>(
    () => (Array.isArray(detail.monthly) ? detail.monthly : []),
    [detail.monthly],
  );
  const factors = useMemo<RiskFactor[]>(
    () => (Array.isArray(detail.factors) ? detail.factors : []),
    [detail.factors],
  );
  const linked = useMemo<LinkedEntity[]>(
    () => (Array.isArray(detail.linkedEntities) ? detail.linkedEntities : []),
    [detail.linkedEntities],
  );

  // ITC exposure logic
  const itcClaimed = detail.totalItcClaimed ?? 0;
  const itcVerified = detail.totalItcVerified ?? 0;
  const itcUnverified = Math.max(0, itcClaimed - itcVerified);
  const itcVerifiedRatio = itcClaimed > 0 ? itcVerified / itcClaimed : 1;
  const hasNoUpstreamFactor = factors.some((f) => f.code === 'ITC_NO_UPSTREAM');
  // RED warning when explicit factor present OR verified ITC is far below claimed.
  const itcAlarm =
    hasNoUpstreamFactor || (itcClaimed > 0 && itcVerifiedRatio < 0.5);

  return (
    <div className="space-y-6">
      {/* ---------------- Header card ---------------- */}
      <Card bodyClassName="p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          {/* Identity block */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold tracking-tight text-govdeep sm:text-2xl">
                {detail.legalName}
              </h2>
              <RiskBadge tier={detail.riskTier} score={detail.riskScore} />
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  detail.filingStatus === 'Regular'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : detail.filingStatus === 'Irregular'
                      ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                      : 'bg-red-50 text-red-700 ring-1 ring-red-200'
                }`}
              >
                {detail.filingStatus}
              </span>
              <RegStatusPill status={detail.registrationStatus} />
              {detail.ringId ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
                  <NetworkIcon className="h-3 w-3" />
                  {detail.ringId}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Trading as{' '}
              <span className="font-semibold text-slate-700">
                {detail.tradeName}
              </span>{' '}
              · <span className="font-mono text-slate-700">{detail.gstin}</span>
            </p>

            <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
              <MetaRow icon={<MapPin className="h-4 w-4" />} label="Location">
                {detail.location}
              </MetaRow>
              <MetaRow icon={<Briefcase className="h-4 w-4" />} label="Sector">
                {detail.sector}
              </MetaRow>
              <MetaRow
                icon={<CalendarDays className="h-4 w-4" />}
                label="Registered"
              >
                {formatDate(detail.registrationDate)}
              </MetaRow>
              <MetaRow
                icon={<FileText className="h-4 w-4" />}
                label="Annual Turnover"
              >
                {compactInr(detail.annualTurnover)}{' '}
                <span className="text-xs font-normal text-slate-400">
                  ({detail.turnoverBand})
                </span>
              </MetaRow>
              <MetaRow
                icon={<Fingerprint className="h-4 w-4" />}
                label="PAN (masked)"
              >
                <span className="font-mono">{detail.panMasked}</span>
              </MetaRow>
              <MetaRow icon={<Users className="h-4 w-4" />} label="Directors">
                {detail.directors && detail.directors.length > 0
                  ? detail.directors.join(', ')
                  : '—'}
              </MetaRow>
              <MetaRow icon={<MapPin className="h-4 w-4" />} label="Principal Place">
                <span className="font-normal text-slate-600">
                  {detail.address}
                </span>
              </MetaRow>
              <MetaRow icon={<Mail className="h-4 w-4" />} label="Contact">
                <span className="font-normal text-slate-600">
                  {detail.contactEmail}
                </span>
              </MetaRow>
              {detail.flagged ? (
                <MetaRow
                  icon={<ShieldAlert className="h-4 w-4" />}
                  label="Revenue at Risk"
                >
                  <span className="font-bold text-red-600">
                    {compactInr(detail.revenueAtRisk)}
                  </span>
                </MetaRow>
              ) : null}
            </div>
          </div>

          {/* Gauge + action */}
          <div className="flex shrink-0 flex-col items-center gap-3 lg:items-end">
            <div className="flex flex-col items-center rounded-2xl border border-slate-100 bg-slate-50/60 px-6 py-4">
              <RiskGauge score={detail.riskScore} size={150} label="AI Risk Score" />
            </div>
            <button
              onClick={() => setCaseDrafted(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-govblue px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep hover:shadow"
            >
              <FolderPlus className="h-4 w-4" />
              Open Investigation Case
            </button>
          </div>
        </div>
      </Card>

      {/* ---------------- GST registration profile ---------------- */}
      <GstProfilePanel detail={detail} />

      {/* ---------------- ITC no-upstream RED warning ---------------- */}
      {itcAlarm ? (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 shadow-card">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-red-800">
              No upstream GSTR-1 source for claimed ITC
            </p>
            <p className="mt-0.5 text-sm text-red-700">
              Of <span className="font-semibold">{compactInr(itcClaimed)}</span>{' '}
              input tax credit claimed, only{' '}
              <span className="font-semibold">{compactInr(itcVerified)}</span>{' '}
              ({pct(itcVerifiedRatio)}) is matched to a filed upstream return.{' '}
              <span className="font-bold">{compactInr(itcUnverified)}</span> of
              ITC has no verifiable supplier-side GSTR-1 — a classic missing-middle
              / fake-invoice signature.
            </p>
          </div>
        </div>
      ) : null}

      {/* ---------------- Charts row ---------------- */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ReturnsChart monthly={monthly} />
        <ItcChart
          monthly={monthly}
          claimed={itcClaimed}
          verified={itcVerified}
          unverified={itcUnverified}
          alarm={itcAlarm}
        />
      </div>

      {/* ---------------- Risk factor breakdown ---------------- */}
      <FactorBreakdown factors={factors} totalScore={detail.riskScore} />

      {/* ---------------- Linked entities + narrative ---------------- */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <LinkedEntitiesPanel center={detail} linked={linked} />
        <Card
          title="Auto-generated case narrative"
          subtitle="Plain-English summary produced by the risk model"
          actions={
            <span className="inline-flex items-center gap-1 rounded-full bg-govblue/10 px-2 py-0.5 text-[11px] font-semibold text-govblue">
              <ShieldAlert className="h-3 w-3" />
              UK-TRIScan AI
            </span>
          }
        >
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {detail.caseNarrative || 'No narrative available for this entity.'}
          </p>
          <Link
            to={`/network/${encodeURIComponent(detail.gstin)}`}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal transition hover:text-govblue"
          >
            <NetworkIcon className="h-4 w-4" />
            Explore the fraud network
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </div>

      {/* ---------------- Case drafted toast ---------------- */}
      {caseDrafted ? (
        <CaseToast
          name={detail.legalName}
          onClose={() => setCaseDrafted(false)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * GSTR-1 vs GSTR-3B chart
 * ------------------------------------------------------------------ */

function ReturnsChart({ monthly }: { monthly: MonthlyReturn[] }) {
  if (monthly.length === 0) {
    return (
      <Card title="GSTR-1 vs GSTR-3B" subtitle="Outward liability vs tax discharged">
        <EmptyState title="No return history" message="No monthly filings on record." />
      </Card>
    );
  }
  const data = monthly.map((m) => ({
    label: m.label,
    'GSTR-1': m.gstr1,
    'GSTR-3B': m.gstr3b,
    Mismatch: m.mismatch,
  }));

  return (
    <Card
      title="GSTR-1 vs GSTR-3B"
      subtitle="Outward liability declared vs tax actually discharged (12 months)"
    >
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={BRAND.slate100} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: BRAND.slate500 }}
              tickLine={false}
              axisLine={{ stroke: BRAND.slate300 }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: BRAND.slate500 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => compactInr(v).replace('₹', '')}
              width={64}
            />
            <Tooltip content={<RupeeTooltip />} cursor={{ fill: BRAND.slate100, opacity: 0.5 }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="GSTR-1" fill={BRAND.govblue} radius={[3, 3, 0, 0]} maxBarSize={18} />
            <Bar dataKey="GSTR-3B" fill={BRAND.teal} radius={[3, 3, 0, 0]} maxBarSize={18} />
            <Line
              type="monotone"
              dataKey="Mismatch"
              stroke={BRAND.red}
              strokeWidth={2}
              dot={{ r: 2 }}
              activeDot={{ r: 4 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Positive mismatch (red line) indicates outward liability declared in
        GSTR-1 exceeding tax discharged in GSTR-3B — i.e. under-payment.
      </p>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * ITC claimed vs verified chart
 * ------------------------------------------------------------------ */

function ItcChart({
  monthly,
  claimed,
  verified,
  unverified,
  alarm,
}: {
  monthly: MonthlyReturn[];
  claimed: number;
  verified: number;
  unverified: number;
  alarm: boolean;
}) {
  const data = monthly.map((m) => ({
    label: m.label,
    'ITC Claimed': m.itcClaimed,
    'ITC Verified': m.itcVerified,
  }));

  return (
    <Card
      title="ITC Claimed vs Verified"
      subtitle="Input tax credit claimed against credit matched to upstream GSTR-1"
    >
      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Claimed
          </p>
          <p className="mt-0.5 text-sm font-bold text-slate-800">
            {compactInr(claimed)}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-600">
            Verified
          </p>
          <p className="mt-0.5 text-sm font-bold text-emerald-700">
            {compactInr(verified)}
          </p>
        </div>
        <div
          className={`rounded-xl px-3 py-2.5 ${
            alarm ? 'bg-red-50' : 'bg-amber-50'
          }`}
        >
          <p
            className={`text-[11px] font-medium uppercase tracking-wide ${
              alarm ? 'text-red-600' : 'text-amber-600'
            }`}
          >
            Unverified
          </p>
          <p
            className={`mt-0.5 text-sm font-bold ${
              alarm ? 'text-red-700' : 'text-amber-700'
            }`}
          >
            {compactInr(unverified)}
          </p>
        </div>
      </div>

      {data.length === 0 ? (
        <EmptyState title="No ITC history" message="No monthly ITC data on record." />
      ) : (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={BRAND.slate100} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: BRAND.slate500 }}
                tickLine={false}
                axisLine={{ stroke: BRAND.slate300 }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: BRAND.slate500 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => compactInr(v).replace('₹', '')}
                width={64}
              />
              <Tooltip content={<RupeeTooltip />} cursor={{ fill: BRAND.slate100, opacity: 0.5 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="ITC Claimed" fill={BRAND.amber} radius={[3, 3, 0, 0]} maxBarSize={16} />
              <Bar dataKey="ITC Verified" fill={BRAND.emerald} radius={[3, 3, 0, 0]} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Explainable risk-factor breakdown (horizontal waterfall)
 * ------------------------------------------------------------------ */

function FactorBreakdown({
  factors,
  totalScore,
}: {
  factors: RiskFactor[];
  totalScore: number;
}) {
  const sumContribution = factors.reduce(
    (acc, f) => acc + (Number.isFinite(f.contribution) ? f.contribution : 0),
    0,
  );
  const maxContribution = factors.reduce(
    (acc, f) => Math.max(acc, f.contribution || 0),
    1,
  );

  return (
    <Card
      title="Explainable risk-factor breakdown"
      subtitle="Every point in the score is attributable to a triggered rule — full transparency for officers"
      actions={
        <span className="inline-flex items-center gap-1 rounded-full bg-govblue/10 px-2.5 py-1 text-xs font-semibold text-govblue">
          Total {Math.round(totalScore)} / 100
        </span>
      }
    >
      {factors.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
          title="No risk factors triggered"
          message="This entity's filing behaviour did not trigger any rules in the risk model — it is treated as low risk."
        />
      ) : (
        <>
          <ul className="space-y-3.5">
            {factors.map((f, i) => {
              const widthPct = Math.max(
                4,
                Math.round((f.contribution / maxContribution) * 100),
              );
              return (
                <li key={`${f.code}-${i}`} className="group">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {f.code}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-800">
                        {f.label}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-900/90 px-2 py-0.5 text-xs font-bold text-white">
                      +{f.contribution}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${widthPct}%`,
                        background: `linear-gradient(90deg, ${BRAND.govblue}, ${BRAND.teal})`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    {f.detail}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
            <span className="text-sm font-semibold text-slate-600">
              Sum of factor contributions
            </span>
            <span className="text-sm font-bold text-slate-900">
              +{sumContribution}{' '}
              <span className="font-normal text-slate-400">
                → clamped to {Math.round(totalScore)} / 100
              </span>
            </span>
          </div>
        </>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Linked entities mini hub-and-spoke
 * ------------------------------------------------------------------ */

function LinkedEntitiesPanel({
  center,
  linked,
}: {
  center: TaxpayerDetail;
  linked: LinkedEntity[];
}) {
  return (
    <Card
      title="Linked entities"
      subtitle="Counterparties, shared-attribute and circular links"
      actions={
        <Link
          to={`/network/${encodeURIComponent(center.gstin)}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-teal transition hover:text-govblue"
        >
          Open full network graph
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {linked.length === 0 ? (
        <EmptyState
          icon={<NetworkIcon className="h-6 w-6" />}
          title="No linked entities"
          message="No counterparties or shared-attribute links were detected for this firm."
        />
      ) : (
        <div className="flex flex-col gap-5 lg:flex-row">
          <HubSpokeSvg center={center} linked={linked} />
          <ul className="flex-1 space-y-2">
            {linked.map((e, i) => (
              <li key={`${e.gstin}-${i}`}>
                <Link
                  to={`/taxpayers/${encodeURIComponent(e.gstin)}`}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2 transition hover:shadow-sm ${
                    e.suspicious
                      ? 'border-red-200 bg-red-50/60 hover:border-red-300'
                      : 'border-slate-200 bg-white hover:border-govblue/30'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: riskColor(e.riskTier) }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {e.legalName}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-400">
                      {e.gstin}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        e.suspicious
                          ? 'bg-red-100 text-red-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {e.relationship}
                    </span>
                    <p className="mt-0.5 text-xs font-semibold text-slate-600">
                      {compactInr(e.transactionValue)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/** Compact inline SVG hub-and-spoke radial of linked entities around the firm. */
function HubSpokeSvg({
  center,
  linked,
}: {
  center: TaxpayerDetail;
  linked: LinkedEntity[];
}) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 80;
  const spokes = linked.slice(0, 8);
  const n = spokes.length;

  const points = spokes.map((e, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, n) - Math.PI / 2;
    return {
      e,
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    };
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto shrink-0"
      role="img"
      aria-label="Linked-entities hub and spoke diagram"
    >
      {/* edges */}
      {points.map((p, i) => (
        <line
          key={`edge-${i}`}
          x1={cx}
          y1={cy}
          x2={p.x}
          y2={p.y}
          stroke={p.e.suspicious ? BRAND.red : BRAND.slate300}
          strokeWidth={p.e.suspicious ? 2.5 : 1.5}
          strokeDasharray={p.e.suspicious ? '0' : '3 3'}
        />
      ))}
      {/* spoke nodes */}
      {points.map((p, i) => (
        <g key={`node-${i}`}>
          <circle
            cx={p.x}
            cy={p.y}
            r={9}
            fill={p.e.suspicious ? BRAND.red : riskColor(p.e.riskTier)}
            stroke="#fff"
            strokeWidth={2}
          >
            <title>
              {p.e.legalName} · {p.e.relationship} · {compactInr(p.e.transactionValue)}
            </title>
          </circle>
        </g>
      ))}
      {/* center node */}
      <circle cx={cx} cy={cy} r={16} fill={BRAND.govdeep} stroke="#fff" strokeWidth={3}>
        <title>{center.legalName}</title>
      </circle>
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fontSize={11}
        fontWeight={700}
        fill="#fff"
      >
        {center.tradeName?.slice(0, 2).toUpperCase() || 'UK'}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Investigation-case drafted toast (cosmetic + navigational)
 * ------------------------------------------------------------------ */

function CaseToast({ name, onClose }: { name: string; onClose: () => void }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-sm">
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-white px-4 py-3.5 shadow-xl ring-1 ring-emerald-100">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-800">
            Investigation case drafted
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            A draft case for{' '}
            <span className="font-semibold text-slate-700">{name}</span> has been
            queued for the SGST enforcement worklist.
          </p>
          <Link
            to="/cases"
            onClick={onClose}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-govblue transition hover:text-govdeep"
          >
            Go to Investigation Worklist
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
        <button
          onClick={onClose}
          aria-label="Dismiss"
          className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
