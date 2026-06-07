import { type ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import TopBar from './TopBar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import WalkthroughOverlay, {
  WalkthroughProvider,
  useWalkthrough,
} from './WalkthroughOverlay';

export interface AppShellProps {
  /** Optional explicit content. Falls back to the router <Outlet/>. */
  children?: ReactNode;
}

/** Inner shell — has access to the walkthrough context from the provider. */
function ShellInner({ children }: AppShellProps) {
  const { open, setOpen } = useWalkthrough();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <TopBar />
      <div className="flex flex-1">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-7xl">
              {children ?? <Outlet />}
            </div>
          </main>
          <Footer />
        </div>
      </div>
      <WalkthroughOverlay open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/**
 * Top-level layout: TopBar + Sidebar + scrollable content (children/Outlet) +
 * Footer, with the presenter WalkthroughOverlay whose open-state lives in the
 * shared context so the TopBar button can toggle it.
 */
export default function AppShell({ children }: AppShellProps) {
  return (
    <WalkthroughProvider>
      <ShellInner>{children}</ShellInner>
    </WalkthroughProvider>
  );
}
