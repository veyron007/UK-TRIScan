/**
 * UK-TRIScan — Network side panel
 * -------------------------------
 * Three modes:
 *   - NarrativePanel: default. Network story + ring members (in loop order) +
 *     legend (risk colours, suspicious edge, circular edge).
 *   - NodePanel: a clicked firm's identity + risk + a link to its 360° profile.
 *   - LinkPanel: a clicked edge's type / transaction value / suspicious flag.
 * Pure presentation; all data flows in from NetworkGraph.tsx.
 */
import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CircleDot,
  ExternalLink,
  MapPin,
  Repeat,
  ShieldAlert,
  Workflow,
  X,
} from 'lucide-react';
import type { GraphNode, NetworkResponse, RiskTier } from '@shared/types';
import { compactInr } from '@/lib/format';
import { riskHex, SECTOR_COLORS } from '@/lib/theme';
import RiskBadge from '@/components/RiskBadge';
import type { FGLink, FGNode } from './forceGraph';

/* ------------------------------------------------------------------ *
 * Small shared bits
 * ------------------------------------------------------------------ */

function PanelShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Back to network overview"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
        {label}
      </span>
      <span className="text-right text-sm font-medium text-slate-700">
        {value}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Node panel
 * ------------------------------------------------------------------ */

export function NodePanel({
  node,
  isRingMember,
  ringIndex,
  onClose,
}: {
  node: GraphNode;
  isRingMember: boolean;
  ringIndex: number | null;
  onClose: () => void;
}) {
  const sectorColor = SECTOR_COLORS[node.sector];
  return (
    <PanelShell title="Entity details" onClose={onClose}>
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
          style={{ backgroundColor: riskHex(node.riskTier) }}
          aria-hidden="true"
        >
          <Workflow className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-slate-900">
            {node.name}
          </p>
          <p className="truncate text-xs text-slate-500">{node.legalName}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <RiskBadge tier={node.riskTier} score={node.riskScore} size="sm" />
        {node.isCenter ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-govblue/10 px-2 py-0.5 text-[11px] font-semibold text-govblue">
            <CircleDot className="h-3 w-3" /> Focus entity
          </span>
        ) : null}
        {isRingMember ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
            <Repeat className="h-3 w-3" />
            {ringIndex !== null ? `Ring node #${ringIndex + 1}` : 'Ring member'}
          </span>
        ) : null}
      </div>

      <div className="mt-4 divide-y divide-slate-100 rounded-xl bg-slate-50/70 px-3 py-1.5">
        <Field
          label="GSTIN"
          value={<span className="font-mono text-xs">{node.id}</span>}
        />
        <Field
          label="Sector"
          value={
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: sectorColor }}
              />
              {node.sector}
            </span>
          }
        />
        <Field
          label="Location"
          value={
            <span className="inline-flex items-center gap-1 text-slate-700">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {node.location}
            </span>
          }
        />
        <Field label="Risk score" value={`${Math.round(node.riskScore)} / 100`} />
        <Field
          label="Revenue at risk"
          value={
            node.revenueAtRisk > 0 ? (
              <span className="font-semibold text-red-600">
                {compactInr(node.revenueAtRisk)}
              </span>
            ) : (
              <span className="text-emerald-600">No exposure</span>
            )
          }
        />
      </div>

      <Link
        to={`/taxpayers/${encodeURIComponent(node.id)}`}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-govblue px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep"
      >
        Open 360° profile
        <ExternalLink className="h-4 w-4" />
      </Link>
    </PanelShell>
  );
}

/* ------------------------------------------------------------------ *
 * Link panel
 * ------------------------------------------------------------------ */

function endpointLabel(end: FGLink['source']): { name: string; gstin: string } {
  if (typeof end === 'string') return { name: end, gstin: end };
  return { name: end.name, gstin: end.id };
}

export function LinkPanel({
  link,
  onClose,
}: {
  link: FGLink;
  onClose: () => void;
}) {
  const from = endpointLabel(link.source);
  const to = endpointLabel(link.target);
  const isCircular = link.type === 'Circular';
  return (
    <PanelShell title="Transaction link" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={
            link.suspicious
              ? 'inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200'
              : 'inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600'
          }
        >
          {link.suspicious ? <ShieldAlert className="h-3 w-3" /> : null}
          {link.suspicious ? 'Suspicious flow' : 'Verified flow'}
        </span>
        {isCircular ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
            <Repeat className="h-3 w-3" /> Circular leg
          </span>
        ) : null}
      </div>

      <div className="mt-4 rounded-xl bg-slate-50/70 p-3">
        <div className="flex items-center gap-2 text-sm">
          <Link
            to={`/taxpayers/${encodeURIComponent(from.gstin)}`}
            className="min-w-0 flex-1 truncate font-semibold text-govblue hover:underline"
            title={from.name}
          >
            {from.name}
          </Link>
          <ArrowRight
            className="h-4 w-4 shrink-0"
            style={{ color: link.suspicious ? riskHex('High') : '#94a3b8' }}
          />
          <Link
            to={`/taxpayers/${encodeURIComponent(to.gstin)}`}
            className="min-w-0 flex-1 truncate text-right font-semibold text-govblue hover:underline"
            title={to.name}
          >
            {to.name}
          </Link>
        </div>
      </div>

      <div className="mt-3 divide-y divide-slate-100 rounded-xl bg-slate-50/70 px-3 py-1.5">
        <Field label="Link type" value={link.type} />
        <Field
          label="Transaction value"
          value={
            <span className="font-semibold text-slate-800">
              {compactInr(link.value)}
            </span>
          }
        />
        <Field label="Caption" value={link.label} />
      </div>

      {link.suspicious ? (
        <p className="mt-3 rounded-xl bg-red-50/60 px-3 py-2.5 text-xs leading-relaxed text-red-700">
          {isCircular
            ? 'This leg closes a circular ITC loop — invoices are passed between shell firms with little or no net tax discharged. Flagged for field verification.'
            : 'Input tax credit on this flow could not be matched to a filed upstream GSTR-1. Treated as missing-middle exposure pending verification.'}
        </p>
      ) : null}
    </PanelShell>
  );
}

/* ------------------------------------------------------------------ *
 * Narrative + legend (default)
 * ------------------------------------------------------------------ */

const RISK_TIERS: RiskTier[] = ['High', 'Medium', 'Low'];

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      <span
        className="h-3 w-3 rounded-full ring-1 ring-black/5"
        style={{ backgroundColor: color }}
      />
      {label}
    </div>
  );
}

function LegendLine({
  color,
  dashed,
  label,
}: {
  color: string;
  dashed?: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      <span className="flex h-3 w-6 items-center">
        <span
          className="h-0 w-full border-t-[3px]"
          style={{
            borderColor: color,
            borderStyle: dashed ? 'dashed' : 'solid',
          }}
        />
      </span>
      {label}
    </div>
  );
}

export function NarrativePanel({
  data,
  nodeById,
  onSelectNode,
}: {
  data: NetworkResponse;
  nodeById: Map<string, FGNode>;
  onSelectNode: (node: GraphNode) => void;
}) {
  const ring = data.ringMembers ?? [];
  return (
    <PanelShell title="Network intelligence">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
        Analyst summary
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
        {data.narrative}
      </p>

      {ring.length > 0 ? (
        <div className="mt-5">
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4 text-red-600" />
            <p className="text-sm font-semibold text-slate-800">
              Circular ring
              {data.ringId ? (
                <span className="ml-1.5 font-mono text-xs text-slate-400">
                  {data.ringId}
                </span>
              ) : null}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {ring.length} shell firms passing fake ITC in a closed loop. Members
            in loop order:
          </p>
          <ol className="mt-2.5 space-y-1.5">
            {ring.map((gstin, idx) => {
              const node = nodeById.get(gstin);
              const name = node?.name ?? gstin;
              return (
                <li key={gstin}>
                  <button
                    type="button"
                    disabled={!node}
                    onClick={() => node && onSelectNode(node)}
                    className="group flex w-full items-center gap-2.5 rounded-xl border border-slate-100 bg-white px-3 py-2 text-left transition hover:border-red-200 hover:bg-red-50/40 disabled:cursor-default disabled:opacity-60"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-[11px] font-bold text-red-700">
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">
                      {name}
                    </span>
                    {node ? (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: riskHex(node.riskTier) }}
                        title={`${node.riskTier} risk`}
                      />
                    ) : null}
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:text-red-500" />
                  </button>
                </li>
              );
            })}
            <li className="flex items-center gap-2 pl-1.5 pt-0.5 text-xs text-slate-400">
              <Repeat className="h-3.5 w-3.5" />
              loop closes back to {nodeById.get(ring[0])?.name ?? ring[0]}
            </li>
          </ol>
        </div>
      ) : null}

      <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Legend
        </p>
        <div className="mt-3 space-y-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Node risk tier
          </p>
          {RISK_TIERS.map((tier) => (
            <LegendSwatch
              key={tier}
              color={riskHex(tier)}
              label={`${tier} risk`}
            />
          ))}
          <div className="!mt-3 border-t border-slate-200/70 pt-3 space-y-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Links
            </p>
            <LegendLine color="#94a3b8" label="Verified supply / linkage" />
            <LegendLine color={riskHex('High')} label="Suspicious flow" />
            <LegendLine
              color={riskHex('High')}
              dashed
              label="Circular-loop leg (animated)"
            />
          </div>
          <p className="!mt-3 flex items-center gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-500">
            <CircleDot className="h-3.5 w-3.5 text-govblue" />
            Halo marks the focus entity &amp; ring members.
          </p>
        </div>
      </div>

      <p className="mt-4 text-center text-[11px] text-slate-400">
        Click any node or link for details · drag to reposition · scroll to zoom
      </p>
    </PanelShell>
  );
}
