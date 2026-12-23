import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] px-6 py-10 text-center">
      <p className="tabular-score text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
        404
      </p>
      <h1 className="mt-2 text-xl font-bold tracking-[-0.02em]">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">
        The requested match or page does not exist.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex h-9 items-center gap-2 rounded-sm bg-[#173D30] px-4 text-xs font-semibold text-[#F5F7F4] transition-colors hover:bg-[#245744]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to matches
      </Link>
    </div>
  );
}
