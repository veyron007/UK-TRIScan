import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import AppShell from '@/components/AppShell';
import { Loading } from '@/components/Loading';
import NotFound from '@/components/NotFound';

/* Pages are lazy-loaded so the initial shell paints instantly and each screen
 * is code-split. Page modules are built as stubs and overwritten per area. */
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const TaxpayerExplorer = lazy(() => import('@/pages/TaxpayerExplorer'));
const EntityProfile = lazy(() => import('@/pages/EntityProfile'));
const NetworkGraph = lazy(() => import('@/pages/NetworkGraph'));
const Worklist = lazy(() => import('@/pages/Worklist'));

/**
 * Root router. A single layout route renders <AppShell> (TopBar + Sidebar +
 * Footer + walkthrough), and child routes render into its <Outlet/>.
 */
export default function App() {
  return (
    <Suspense fallback={<Loading message="Loading UK-TRIScan…" />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="taxpayers" element={<TaxpayerExplorer />} />
          <Route path="taxpayers/:gstin" element={<EntityProfile />} />
          <Route path="network" element={<NetworkGraph />} />
          <Route path="network/:gstin" element={<NetworkGraph />} />
          <Route path="cases" element={<Worklist />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
