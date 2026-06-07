/**
 * UK-TRIScan — local typing shim for react-force-graph-2d
 * -------------------------------------------------------
 * The library ships its own declarations, but to keep this page strictly
 * type-correct regardless of how the dependency resolves under Vite/TS, we
 * model just the surface we use (ForceGraph2D props + the imperative ref API)
 * with local, well-typed interfaces. `react-force-graph-2d` is a *default*
 * export and is client-only — both fine in this SPA.
 *
 * Everything here is presentation glue; no synthetic data lives in this file.
 */
import type { ComponentType, MutableRefObject } from 'react';
import type { GraphNode, GraphEdge } from '@shared/types';

/* ------------------------------------------------------------------ *
 * Render-time node/link shapes
 * ------------------------------------------------------------------ *
 * The force engine mutates nodes/links in place, attaching simulated x/y
 * coordinates and (for links) resolving `source`/`target` into the node
 * objects. We extend the contract types with those optional runtime fields
 * so canvas painters can read them without `any`.
 */

/** A graph node enriched with force-simulation coordinates. */
export interface FGNode extends GraphNode {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}

/**
 * A graph link. After the simulation resolves references, `source`/`target`
 * become the node objects rather than the id strings we feed in.
 */
export interface FGLink extends Omit<GraphEdge, 'source' | 'target'> {
  source: string | FGNode;
  target: string | FGNode;
}

/** The `{ nodes, links }` payload ForceGraph2D consumes. */
export interface FGData {
  nodes: FGNode[];
  links: FGLink[];
}

/** A 2D canvas rendering context (browser-native). */
export type Ctx2D = CanvasRenderingContext2D;

/** Subset of ForceGraph2D props the page actually sets. */
export interface ForceGraph2DProps {
  ref?: MutableRefObject<ForceGraphHandle | null>;
  graphData: FGData;
  width?: number;
  height?: number;
  backgroundColor?: string;

  nodeId?: string;
  nodeLabel?: string;
  nodeRelSize?: number;
  nodeVal?: (node: FGNode) => number;
  nodeColor?: (node: FGNode) => string;
  nodeCanvasObject?: (node: FGNode, ctx: Ctx2D, globalScale: number) => void;
  nodePointerAreaPaint?: (
    node: FGNode,
    color: string,
    ctx: Ctx2D,
    globalScale: number,
  ) => void;

  linkColor?: (link: FGLink) => string;
  linkWidth?: (link: FGLink) => number;
  linkCurvature?: number | ((link: FGLink) => number);
  linkDirectionalArrowLength?: number | ((link: FGLink) => number);
  linkDirectionalArrowRelPos?: number | ((link: FGLink) => number);
  linkDirectionalArrowColor?: (link: FGLink) => string;
  linkDirectionalParticles?: number | ((link: FGLink) => number);
  linkDirectionalParticleWidth?: number | ((link: FGLink) => number);
  linkDirectionalParticleColor?: (link: FGLink) => string;
  linkDirectionalParticleSpeed?: number | ((link: FGLink) => number);

  cooldownTicks?: number;
  d3VelocityDecay?: number;
  d3AlphaDecay?: number;
  warmupTicks?: number;
  enableNodeDrag?: boolean;
  enableZoomInteraction?: boolean;
  enablePanInteraction?: boolean;
  minZoom?: number;
  maxZoom?: number;

  onNodeClick?: (node: FGNode) => void;
  onLinkClick?: (link: FGLink) => void;
  onBackgroundClick?: () => void;
  onEngineStop?: () => void;
}

/** Imperative handle exposed via ForceGraph2D's ref. */
export interface ForceGraphHandle {
  zoomToFit: (durationMs?: number, padding?: number) => void;
  centerAt: (x?: number, y?: number, durationMs?: number) => void;
  zoom: (scale?: number, durationMs?: number) => number | void;
  d3ReheatSimulation?: () => void;
}

export type ForceGraph2DComponent = ComponentType<ForceGraph2DProps>;
