import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check, Plus, Radio, Search, Settings2, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { listMatches } from '../lib/matchApi.js';
import { formatMatchDate, getPublicMatchUrl } from '../lib/constants.js';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';

const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
];

const BADGE_VARIANT = {
  live: 'live',
  upcoming: 'neutral',
  completed: 'success',
  abandoned: 'danger',
};

export function DashboardPage() {
  const { isAdmin, user } = useAuth();
  const [matches, setMatches] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const result = await listMatches(params);
      setMatches(result.matches || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  async function copyLink(publicId) {
    try {
      await navigator.clipboard.writeText(getPublicMatchUrl(publicId));
      setCopiedId(publicId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts.
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            {isAdmin ? 'Admin Console' : 'Scorer Workspace'}
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-[-0.02em] sm:text-2xl">
            {isAdmin ? 'All Matches' : `Assigned to ${user?.name}`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <Link
                to="/admin/scorers"
                className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
              >
                <Users className="h-3.5 w-3.5" />
                Manage Scorers
              </Link>
              <Link
                to="/matches/new"
                className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-[#173D30] px-3.5 text-xs font-semibold text-[#F5F7F4] hover:bg-[#245744]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Match
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`h-8 rounded-sm px-3 text-xs font-semibold transition-colors ${
                statusFilter === tab.key
                  ? 'bg-[#173D30] text-[#F5F7F4]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search match, team or ground"
            className="h-8 w-full rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#173D30] focus:outline-none"
          />
        </div>
      </div>

      <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />

      <div className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
        {loading ? (
          <div className="px-5 py-10 text-center text-xs text-[var(--text-secondary)]">
            Loading matches...
          </div>
        ) : matches.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-semibold">No matches found</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isAdmin
                ? 'Create a tennis ball match to assign a scorer and start live updates.'
                : 'Ask your admin to assign you to an upcoming or live match.'}
            </p>
            {isAdmin && (
              <Link to="/matches/new" className="mt-4 inline-block">
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  Create First Match
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {matches.map((match) => (
              <div
                key={match.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      variant={BADGE_VARIANT[match.status] || 'neutral'}
                      label={match.status}
                    />
                    <span className="tabular-score text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                      {match.oversPerInnings} Ov • {match.ground}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {formatMatchDate(match.matchDate)}
                    </span>
                  </div>

                  <h2 className="mt-1.5 truncate text-sm font-bold tracking-[-0.01em] sm:text-[15px]">
                    {match.teams.teamA.name} vs {match.teams.teamB.name}
                  </h2>

                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                    {match.name}
                    {match.result?.summary ? ` — ${match.result.summary}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyLink(match.publicId)}
                    title="Copy public live scorecard URL"
                    className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[var(--border-default)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    {copiedId === match.publicId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16875B]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Share
                      </>
                    )}
                  </button>

                  <Link
                    to={`/matches/${match.id}/manage`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Setup
                  </Link>

                  <Link
                    to={`/matches/${match.id}/score`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-[#173D30] px-3 text-xs font-semibold text-[#F5F7F4] hover:bg-[#245744]"
                  >
                    <Radio className="h-3.5 w-3.5 text-[#B9E889]" />
                    {match.status === 'live' ? 'Score Live' : 'Console'}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
