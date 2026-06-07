import { Compass, ShieldAlert } from 'lucide-react';
import Logo from './Logo';
import { useWalkthrough } from './WalkthroughOverlay';

export interface TopBarProps {
  /** As-of date label shown in the synthetic-data chip. */
  asOf?: string;
}

/**
 * Sticky government app bar: emblem + product title/subtitle on the left, a
 * "Demo Walkthrough" trigger and a synthetic-data / as-of chip on the right.
 */
export default function TopBar({ asOf = '07 Jun 2026' }: TopBarProps) {
  const { setOpen } = useWalkthrough();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={38} className="shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight text-govdeep sm:text-lg">
              UK-TRIScan — Tax Revenue Intelligence
            </h1>
            <p className="truncate text-xs text-slate-500">
              Government of Uttarakhand · State Tax Department
            </p>
          </div>
        </div>

        {/* Right cluster */}
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span
            className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 sm:inline-flex"
            title="All figures are synthetic and for illustration only"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Synthetic data · as of {asOf}
          </span>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-govblue px-3 py-2 text-sm font-semibold text-white shadow-soft transition hover:bg-govdeep focus-visible:ring-2 focus-visible:ring-teal"
          >
            <Compass className="h-4 w-4" />
            <span className="hidden sm:inline">Demo Walkthrough</span>
            <span className="sm:hidden">Walkthrough</span>
          </button>
        </div>
      </div>
    </header>
  );
}
