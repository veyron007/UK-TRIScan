import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Share2,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react';
import clsx from 'clsx';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Match nested routes (e.g. /taxpayers/:gstin) for active state. */
  matchPrefix?: string;
}

const NAV: NavItem[] = [
  { to: '/', label: 'Command Dashboard', icon: LayoutDashboard },
  {
    to: '/taxpayers',
    label: 'Taxpayer Explorer',
    icon: Building2,
    matchPrefix: '/taxpayers',
  },
  {
    to: '/network',
    label: 'Fraud Network',
    icon: Share2,
    matchPrefix: '/network',
  },
  { to: '/cases', label: 'Investigation Worklist', icon: ClipboardList },
];

export interface SidebarProps {
  className?: string;
}

/**
 * Fixed-width left navigation rail with active-route highlighting in
 * teal/blue. Hidden below the `md` breakpoint where the layout collapses.
 */
export default function Sidebar({ className }: SidebarProps) {
  const { pathname } = useLocation();

  const isActive = (item: NavItem): boolean => {
    if (item.to === '/') return pathname === '/';
    if (item.matchPrefix) return pathname.startsWith(item.matchPrefix);
    return pathname === item.to;
  };

  return (
    <aside
      className={clsx(
        'hidden w-64 shrink-0 border-r border-slate-200 bg-white md:block',
        className,
      )}
    >
      <nav className="sticky top-16 flex flex-col gap-1 p-3">
        <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Intelligence
        </p>
        {NAV.map((item) => {
          const { to, label, icon: Icon } = item;
          const active = isActive(item);
          return (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={clsx(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                active
                  ? 'bg-teal/10 text-teal ring-1 ring-teal/20'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-govblue',
              )}
            >
              <Icon
                className={clsx(
                  'h-5 w-5 shrink-0 transition',
                  active
                    ? 'text-teal'
                    : 'text-slate-400 group-hover:text-govblue',
                )}
              />
              <span className="truncate">{label}</span>
            </NavLink>
          );
        })}

        <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
          <p className="text-xs font-semibold text-slate-600">
            Revenue Intelligence
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Rule-based AI risk model scanning ~220 Uttarakhand-registered firms
            for fake-ITC and circular-trading fraud.
          </p>
        </div>
      </nav>
    </aside>
  );
}
