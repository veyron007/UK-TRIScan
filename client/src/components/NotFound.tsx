import { Link } from 'react-router-dom';
import { Compass, MapPinOff } from 'lucide-react';
import PageHeader from './PageHeader';
import EmptyState from './EmptyState';

/** Catch-all 404 screen for unknown routes. */
export default function NotFound() {
  return (
    <>
      <PageHeader
        title="Page not found"
        subtitle="The requested screen does not exist in UK-TRIScan."
        icon={<MapPinOff className="h-5 w-5" />}
      />
      <EmptyState
        icon={<Compass className="h-6 w-6" />}
        title="Off the map"
        message="This route is not part of the demo. Return to the Command Dashboard to continue."
        action={
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl bg-govblue px-4 py-2 text-sm font-semibold text-white hover:bg-govdeep"
          >
            <Compass className="h-4 w-4" />
            Back to Dashboard
          </Link>
        }
      />
    </>
  );
}
