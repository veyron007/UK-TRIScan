import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { X, Compass, ArrowRight } from 'lucide-react';
import Logo from './Logo';

/* ------------------------------------------------------------------ *
 * Walkthrough context — lets TopBar (or anything else) toggle the
 * presenter overlay owned by AppShell.
 * ------------------------------------------------------------------ */

export interface WalkthroughContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const WalkthroughContext = createContext<WalkthroughContextValue | null>(null);

export interface WalkthroughProviderProps {
  children: ReactNode;
}

/** Wrap the app once (AppShell does this) to expose useWalkthrough(). */
export function WalkthroughProvider({ children }: WalkthroughProviderProps) {
  const [open, setOpen] = useState(false);
  return (
    <WalkthroughContext.Provider value={{ open, setOpen }}>
      {children}
    </WalkthroughContext.Provider>
  );
}

/** Access the shared walkthrough open-state. Safe outside a provider (no-op). */
export function useWalkthrough(): WalkthroughContextValue {
  const ctx = useContext(WalkthroughContext);
  if (ctx) return ctx;
  // Defensive fallback so a stray consumer never crashes the demo.
  return { open: false, setOpen: () => undefined };
}

/* ------------------------------------------------------------------ *
 * The 5-step pitch flow — fixed copy per the build contract.
 * ------------------------------------------------------------------ */

interface Step {
  n: number;
  title: string;
  route: string;
  routeLabel: string;
  helper: string;
}

const STEPS: Step[] = [
  {
    n: 1,
    title: 'Command Dashboard',
    route: '/',
    routeLabel: '/',
    helper:
      'Note the headline "Revenue at Risk Identified" (~₹309 Cr) and the Top-5 high-risk entities.',
  },
  {
    n: 2,
    title: 'Open #1 — Shivalik Transformers, Sitarganj (~₹145 Cr)',
    route: '/taxpayers',
    routeLabel: '/taxpayers',
    helper:
      'Review the explainable AI risk factors and the GSTR-1 vs GSTR-3B mismatch.',
  },
  {
    n: 3,
    title: 'Fraud Network',
    route: '/network',
    routeLabel: '/network',
    helper:
      'Watch the Sitarganj–Kashipur circular-trading ring form a closed loop; click a red (suspicious) edge.',
  },
  {
    n: 4,
    title: 'Missing-middle case — Ganga Electricals, Haridwar SIDCUL (~₹14 Cr)',
    route: '/taxpayers',
    routeLabel: '/taxpayers',
    helper: 'ITC claimed with no upstream GSTR-1 source.',
  },
  {
    n: 5,
    title: 'Investigation Worklist',
    route: '/cases',
    routeLabel: '/cases',
    helper: 'Assign a case to an officer and advance its status live.',
  },
];

export interface WalkthroughOverlayProps {
  /** Controlled open state. */
  open: boolean;
  /** Called when the overlay requests to close (X / backdrop / Esc). */
  onClose: () => void;
}

/**
 * Toggleable modal listing the 5-step pitch flow so the presenter never loses
 * the thread. Closes via the X button, backdrop click, or the Escape key.
 */
export default function WalkthroughOverlay({
  open,
  onClose,
}: WalkthroughOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // Lock background scroll while the modal is open.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Demo walkthrough"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close walkthrough"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
      />

      {/* Panel */}
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-200">
        {/* Header */}
        <div className="flex items-start gap-4 bg-gradient-to-r from-govdeep to-govblue px-6 py-5 text-white">
          <Logo size={40} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-teal-soft">
              <Compass className="h-4 w-4" />
              Demo Walkthrough
            </div>
            <h2 className="mt-0.5 text-lg font-bold leading-tight">
              UK-TRIScan — 5-Step Pitch Flow
            </h2>
            <p className="mt-0.5 text-sm text-white/80">
              Follow these steps to demonstrate the fake-ITC fraud-detection
              story end to end.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Steps */}
        <ol className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto px-2 py-2">
          {STEPS.map((step) => (
            <li key={step.n} className="flex gap-4 rounded-xl p-4 hover:bg-slate-50">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal/10 text-sm font-bold text-teal">
                {step.n}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-800">{step.title}</p>
                <p className="mt-0.5 text-sm text-slate-500">{step.helper}</p>
                <Link
                  to={step.route}
                  onClick={onClose}
                  className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-govblue hover:text-teal"
                >
                  Go to {step.routeLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </li>
          ))}
        </ol>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-3">
          <span className="pill bg-amber-50 text-amber-700 ring-1 ring-amber-200">
            DEMO DATA — synthetic
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-govblue px-4 py-2 text-sm font-semibold text-white hover:bg-govdeep"
          >
            Start the demo
          </button>
        </div>
      </div>
    </div>
  );
}
