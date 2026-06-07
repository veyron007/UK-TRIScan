/**
 * UK-TRIScan — Fraud Network Graph
 * --------------------------------
 * Interactive force-directed map of supply links, shared-address/director
 * clusters and circular-trading rings around a focus firm. With no :gstin the
 * server returns the Sitarganj/Kashipur RING-STG-01 closed loop, so the fraud
 * ring is visible the instant the screen loads.
 *
 * - Reads optional :gstin (react-router) → centres the ego-graph; else default ring.
 * - Search box recentres (navigate to /network/:gstin); "Focus circular ring" resets.
 * - Custom canvas painting: risk-tiered nodes, size scaled by exposure/score,
 *   labels, halos for the focus entity & ring members; suspicious edges in red,
 *   circular legs animated with directional particles.
 * - Side panel: node details / link details / default network narrative + ring.
 *
 * The graph container is explicitly sized via a ResizeObserver so ForceGraph2D
 * always has concrete width/height to render into. All data is synthetic.
 */
import {
  type FormEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
// react-force-graph-2d is a client-only *default* export. We normalise it to a
// locally-typed component so this page's props/ref stay strictly typed and
// independent of how the dependency's own declarations resolve under Vite/TS.
import ForceGraph2DImport from 'react-force-graph-2d';
import {
  Crosshair,
  Network as NetworkIcon,
  Search,
  Share2,
  TriangleAlert,
} from 'lucide-react';

import type { GraphNode, NetworkResponse } from '@shared/types';
import { getNetwork } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { riskHex } from '@/lib/theme';
import { compactInr } from '@/lib/format';

import PageHeader from '@/components/PageHeader';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import { Shimmer } from '@/components/Loading';

import {
  type FGData,
  type FGLink,
  type FGNode,
  type ForceGraph2DComponent,
  type ForceGraphHandle,
} from './network/forceGraph';
import { LinkPanel, NarrativePanel, NodePanel } from './network/SidePanel';

/** Locally-typed view of the force-graph component (see forceGraph.ts). */
const ForceGraph2D = ForceGraph2DImport as unknown as ForceGraph2DComponent;

const RING_HIGH = riskHex('High');

/* ------------------------------------------------------------------ *
 * Sizing — keeps ForceGraph2D fed with concrete pixel dimensions
 * ------------------------------------------------------------------ */

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return { ref, ...size };
}

/* ------------------------------------------------------------------ *
 * Node sizing helper — exposure first, score as fallback
 * ------------------------------------------------------------------ */

function nodeRadius(node: FGNode): number {
  const base = 3.5;
  const scoreBoost = (node.riskScore / 100) * 4.5;
  // Exposure on a log scale so the ₹150 Cr firm stands out without dwarfing all.
  const expBoost =
    node.revenueAtRisk > 0 ? Math.min(7, Math.log10(node.revenueAtRisk / 1e6) * 1.6) : 0;
  const centerBoost = node.isCenter ? 2.5 : 0;
  return base + scoreBoost + Math.max(0, expBoost) + centerBoost;
}

/* ------------------------------------------------------------------ *
 * Page
 * ------------------------------------------------------------------ */

export default function NetworkGraph() {
  const { gstin } = useParams<{ gstin?: string }>();
  const navigate = useNavigate();

  const { data, loading, error, reload } = useAsync<NetworkResponse>(
    () => getNetwork(gstin),
    [gstin],
  );

  const fgRef = useRef<ForceGraphHandle | null>(null);
  const { ref: stageRef, w, h } = useElementSize<HTMLDivElement>();

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedLink, setSelectedLink] = useState<FGLink | null>(null);
  const [searchValue, setSearchValue] = useState('');

  // Reset selection + search box when the focused graph changes.
  useEffect(() => {
    setSelectedNodeId(null);
    setSelectedLink(null);
    setSearchValue('');
  }, [gstin]);

  /* ---- derive graph data + lookups ---- */

  const graphData: FGData = useMemo(() => {
    if (!data) return { nodes: [], links: [] };
    const nodes: FGNode[] = data.nodes.map((n) => ({ ...n }));
    const links: FGLink[] = data.edges.map((e) => ({
      source: e.source,
      target: e.target,
      value: e.value,
      type: e.type,
      suspicious: e.suspicious,
      label: e.label,
    }));
    return { nodes, links };
  }, [data]);

  const nodeById = useMemo(() => {
    const m = new Map<string, FGNode>();
    for (const n of graphData.nodes) m.set(n.id, n);
    return m;
  }, [graphData]);

  const ringMembers = useMemo(() => data?.ringMembers ?? [], [data]);
  const ringSet = useMemo(() => new Set(ringMembers), [ringMembers]);
  const ringIndex = useMemo(() => {
    const m = new Map<string, number>();
    ringMembers.forEach((id, i) => m.set(id, i));
    return m;
  }, [ringMembers]);

  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null;

  const maxValue = useMemo(() => {
    let mx = 1;
    for (const l of graphData.links) mx = Math.max(mx, l.value);
    return mx;
  }, [graphData]);

  /* ---- imperative: fit to view once the layout settles ---- */

  const fitView = useCallback(() => {
    const handle = fgRef.current;
    if (handle) handle.zoomToFit(600, 60);
  }, []);

  // Re-fit when the data set or canvas size changes (after a tick to let the
  // engine warm up).
  useEffect(() => {
    if (!data || w === 0 || h === 0) return;
    const t = window.setTimeout(fitView, 350);
    return () => window.clearTimeout(t);
  }, [data, w, h, fitView]);

  /* ---- link styling ---- */

  const linkColor = useCallback((l: FGLink): string => {
    if (l.type === 'Circular') return RING_HIGH;
    if (l.suspicious) return 'rgba(220,38,38,0.85)';
    return 'rgba(100,116,139,0.35)';
  }, []);

  const linkWidth = useCallback(
    (l: FGLink): number => {
      const scaled = 0.6 + (l.value / maxValue) * 5;
      return l.suspicious || l.type === 'Circular' ? scaled + 0.8 : scaled;
    },
    [maxValue],
  );

  const linkParticles = useCallback(
    (l: FGLink): number => (l.type === 'Circular' ? 4 : l.suspicious ? 2 : 0),
    [],
  );

  const linkParticleWidth = useCallback(
    (l: FGLink): number => (l.type === 'Circular' ? 3 : 2),
    [],
  );

  const linkParticleColor = useCallback(
    (l: FGLink): string => (l.type === 'Circular' ? RING_HIGH : 'rgba(220,38,38,0.9)'),
    [],
  );

  const linkArrowLength = useCallback(
    (l: FGLink): number => (l.suspicious || l.type === 'Circular' ? 4.5 : 3),
    [],
  );

  const linkCurvature = useCallback(
    (l: FGLink): number => (l.type === 'Circular' ? 0.28 : 0),
    [],
  );

  /* ---- custom node painting ---- */

  const paintNode = useCallback(
    (node: FGNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const r = nodeRadius(node);
      const color = riskHex(node.riskTier);
      const inRing = ringSet.has(node.id) || node.inRing;
      const isSelected = node.id === selectedNodeId;

      // Halo for focus / ring / selected nodes.
      if (node.isCenter || inRing || isSelected) {
        ctx.beginPath();
        ctx.arc(x, y, r + 4.5, 0, 2 * Math.PI);
        ctx.fillStyle = node.isCenter
          ? 'rgba(14,77,146,0.18)'
          : inRing
            ? 'rgba(220,38,38,0.16)'
            : 'rgba(15,23,42,0.10)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, r + 2.4, 0, 2 * Math.PI);
        ctx.lineWidth = node.isCenter ? 2 : 1.6;
        ctx.strokeStyle = node.isCenter
          ? '#0e4d92'
          : inRing
            ? RING_HIGH
            : '#334155';
        ctx.setLineDash(inRing && !node.isCenter ? [3, 2] : []);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Node body.
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Centre dot for focus entity.
      if (node.isCenter) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.5, r * 0.32), 0, 2 * Math.PI);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      // Trade-name label (only render when zoomed enough to stay legible).
      if (globalScale > 1.2 || node.isCenter || inRing) {
        const fontSize = Math.max(2.5, 11 / globalScale);
        ctx.font = `${node.isCenter ? '700' : '600'} ${fontSize}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const label = node.name.length > 22 ? `${node.name.slice(0, 21)}…` : node.name;
        const tw = ctx.measureText(label).width;
        const pad = 2 / globalScale;
        const ly = y + r + 2.5;
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.fillRect(x - tw / 2 - pad, ly - pad, tw + pad * 2, fontSize + pad * 2);
        ctx.fillStyle = node.isCenter ? '#0b3b6f' : '#334155';
        ctx.fillText(label, x, ly);
      }
    },
    [ringSet, selectedNodeId],
  );

  const paintPointerArea = useCallback(
    (node: FGNode, color: string, ctx: CanvasRenderingContext2D) => {
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      ctx.beginPath();
      ctx.arc(x, y, nodeRadius(node) + 4, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    },
    [],
  );

  /* ---- interactions ---- */

  const handleNodeClick = useCallback((node: FGNode) => {
    setSelectedLink(null);
    setSelectedNodeId(node.id);
  }, []);

  const handleLinkClick = useCallback((link: FGLink) => {
    setSelectedNodeId(null);
    setSelectedLink(link);
  }, []);

  const handleBackgroundClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedLink(null);
  }, []);

  const selectNodeFromPanel = useCallback(
    (node: GraphNode) => {
      setSelectedLink(null);
      setSelectedNodeId(node.id);
      const live = nodeById.get(node.id);
      const handle = fgRef.current;
      if (handle && live && live.x !== undefined && live.y !== undefined) {
        handle.centerAt(live.x, live.y, 500);
        handle.zoom(2.6, 500);
      }
    },
    [nodeById],
  );

  const submitSearch = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const q = searchValue.trim();
      if (!q) return;
      navigate(`/network/${encodeURIComponent(q.toUpperCase())}`);
    },
    [navigate, searchValue],
  );

  const focusRing = useCallback(() => navigate('/network'), [navigate]);

  /* ---- header actions (shared across states) ---- */

  const headerActions = (
    <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
      <form onSubmit={submitSearch} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          placeholder="Search by GSTIN…"
          spellCheck={false}
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 font-mono text-sm text-slate-700 shadow-sm transition placeholder:font-sans placeholder:text-slate-400 focus:border-govblue focus:outline-none focus:ring-2 focus:ring-govblue/20 sm:w-64"
          aria-label="Search the fraud network by GSTIN"
        />
      </form>
      <button
        type="button"
        onClick={focusRing}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-govblue px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-govdeep"
      >
        <Crosshair className="h-4 w-4" />
        Focus circular ring
      </button>
    </div>
  );

  /* ---- summary chips (top of graph card) ---- */

  const totalExposure = useMemo(
    () => (data ? data.nodes.reduce((s, n) => s + n.revenueAtRisk, 0) : 0),
    [data],
  );
  const suspiciousCount = useMemo(
    () => (data ? data.edges.filter((e) => e.suspicious).length : 0),
    [data],
  );

  return (
    <>
      <PageHeader
        title="Fraud Network"
        subtitle="Circular-trading rings, shared-cluster links and fake-ITC supply chains"
        icon={<Share2 className="h-5 w-5" />}
        actions={headerActions}
      />

      {/* Loading */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
          <Card bodyClassName="p-0">
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-3">
              <Shimmer className="h-4 w-40" />
              <Shimmer className="ml-auto h-4 w-28" />
            </div>
            <div className="relative h-[68vh] overflow-hidden">
              <Shimmer className="h-full w-full rounded-none" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400">
                <NetworkIcon className="h-8 w-8 animate-pulse text-teal" />
                <span className="text-sm font-medium">
                  Mapping the fraud network…
                </span>
              </div>
            </div>
          </Card>
          <Card bodyClassName="p-0">
            <div className="space-y-3 p-5">
              <Shimmer className="h-4 w-32" />
              <Shimmer className="h-3 w-full" />
              <Shimmer className="h-3 w-5/6" />
              <Shimmer className="h-3 w-2/3" />
              <Shimmer className="mt-4 h-10 w-full" />
              <Shimmer className="h-10 w-full" />
              <Shimmer className="h-10 w-full" />
            </div>
          </Card>
        </div>
      ) : error ? (
        /* Error */
        <EmptyState
          icon={<TriangleAlert className="h-6 w-6 text-red-500" />}
          title="Could not load the fraud network"
          message={error}
          action={
            <div className="flex gap-2">
              <button
                type="button"
                onClick={reload}
                className="rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white transition hover:bg-govdeep"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={focusRing}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Focus circular ring
              </button>
            </div>
          }
        />
      ) : !data || data.nodes.length === 0 ? (
        /* Empty / unknown gstin */
        <EmptyState
          icon={<NetworkIcon className="h-6 w-6 text-slate-400" />}
          title={
            gstin
              ? `No network found for ${gstin}`
              : 'No network data available'
          }
          message={
            gstin
              ? 'This GSTIN has no mapped supply links or cluster relationships. Try the flagged Sitarganj/Kashipur ring instead.'
              : 'Reset to the default circular-trading ring to explore the network.'
          }
          action={
            <button
              type="button"
              onClick={focusRing}
              className="inline-flex items-center gap-2 rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white transition hover:bg-govdeep"
            >
              <Crosshair className="h-4 w-4" />
              Focus circular ring
            </button>
          }
        />
      ) : (
        /* Loaded */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
          <Card bodyClassName="p-0" className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 px-5 py-3">
              <div className="flex items-center gap-2">
                <NetworkIcon className="h-4 w-4 text-govblue" />
                <span className="text-sm font-semibold text-slate-800">
                  {data.ringId ? (
                    <>
                      Circular ring{' '}
                      <span className="font-mono text-xs text-slate-400">
                        {data.ringId}
                      </span>
                    </>
                  ) : (
                    <>Ego-network · {data.nodes.length} entities</>
                  )}
                </span>
              </div>
              <div className="ml-auto flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                  {data.nodes.length} nodes · {data.edges.length} links
                </span>
                {suspiciousCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700 ring-1 ring-red-200">
                    <TriangleAlert className="h-3 w-3" />
                    {suspiciousCount} suspicious
                  </span>
                ) : null}
                {totalExposure > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 ring-1 ring-amber-200">
                    {compactInr(totalExposure)} exposure
                  </span>
                ) : null}
              </div>
            </div>

            <div
              ref={stageRef}
              className="relative h-[68vh] w-full bg-gradient-to-br from-slate-50 to-slate-100/70"
            >
              {w > 0 && h > 0 ? (
                <ForceGraph2D
                  ref={fgRef}
                  graphData={graphData}
                  width={w}
                  height={h}
                  backgroundColor="rgba(0,0,0,0)"
                  nodeRelSize={1}
                  nodeVal={(n) => nodeRadius(n)}
                  nodeColor={(n) => riskHex(n.riskTier)}
                  nodeCanvasObject={paintNode}
                  nodePointerAreaPaint={paintPointerArea}
                  linkColor={linkColor}
                  linkWidth={linkWidth}
                  linkCurvature={linkCurvature}
                  linkDirectionalArrowLength={linkArrowLength}
                  linkDirectionalArrowRelPos={0.85}
                  linkDirectionalArrowColor={linkColor}
                  linkDirectionalParticles={linkParticles}
                  linkDirectionalParticleWidth={linkParticleWidth}
                  linkDirectionalParticleColor={linkParticleColor}
                  linkDirectionalParticleSpeed={0.006}
                  cooldownTicks={120}
                  d3VelocityDecay={0.32}
                  warmupTicks={20}
                  minZoom={0.4}
                  maxZoom={8}
                  onNodeClick={handleNodeClick}
                  onLinkClick={handleLinkClick}
                  onBackgroundClick={handleBackgroundClick}
                  onEngineStop={fitView}
                />
              ) : null}

              <button
                type="button"
                onClick={fitView}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur transition hover:bg-white"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Fit to view
              </button>

              <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-500 shadow-sm backdrop-blur">
                Drag · scroll to zoom · click for details
              </div>
            </div>
          </Card>

          {/* Side panel */}
          <Card bodyClassName="p-0" className="overflow-hidden lg:max-h-[calc(68vh+49px)]">
            {selectedNode ? (
              <NodePanel
                node={selectedNode}
                isRingMember={ringSet.has(selectedNode.id) || selectedNode.inRing}
                ringIndex={ringIndex.has(selectedNode.id) ? ringIndex.get(selectedNode.id)! : null}
                onClose={() => setSelectedNodeId(null)}
              />
            ) : selectedLink ? (
              <LinkPanel link={selectedLink} onClose={() => setSelectedLink(null)} />
            ) : (
              <NarrativePanel
                data={data}
                nodeById={nodeById}
                onSelectNode={selectNodeFromPanel}
              />
            )}
          </Card>
        </div>
      )}
    </>
  );
}
