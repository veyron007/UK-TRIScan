import { ShieldAlert } from 'lucide-react';

export interface FooterProps {
  className?: string;
}

/**
 * Standard page footer. Carries the mandatory synthetic-data demo badge plus
 * the department copyright line. Rendered once by AppShell on every screen.
 */
export default function Footer({ className }: FooterProps) {
  return (
    <footer
      className={
        'border-t border-slate-200 bg-white px-4 py-4 sm:px-6 ' +
        (className ?? '')
      }
    >
      <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
          <ShieldAlert className="h-3.5 w-3.5" />
          DEMO DATA — synthetic, for illustration only
        </span>
        <span className="text-xs text-slate-500">
          © Government of Uttarakhand · State Tax Department · UK-TRIScan v1.0
        </span>
      </div>
    </footer>
  );
}
