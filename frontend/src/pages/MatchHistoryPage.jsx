import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Printer, Search } from 'lucide-react';
import { fetchPublicMatches } from '../lib/publicApi.js';
import { formatMatchDate } from '../lib/constants.js';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';

export function MatchHistoryPage() {
  const [matches, setMatches] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchPublicMatches({
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: search.trim() || undefined,
        limit: 50,
      });
      const finished = (data.matches || []).filter(
        (m) => m.status === 'completed' || m.status === 'abandoned'
      );
      setMatches(finished);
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

  function getTeamScore(match, teamKey) {
    const summaries = match.liveState?.inningsSummaries || [];
    const found = summaries.find((s) => s.battingTeamKey === teamKey);
    if (!found) return '—';
    return `${found.runs}/${found.wickets} (${found.oversDisplay})`;
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
          Archive
        </p>
        <h1 className="mt-1 text-xl font-bold tracking-[-0.02em] sm:text-2xl">
          Match History
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Browse completed local matches, review full scorecards, and print or export PDF reports.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1">
          {[
            { key: 'all', label: 'All Finished' },
            { key: 'completed', label: 'Completed' },
            { key: 'abandoned', label: 'Abandoned' },
          ].map((tab) => (
            <button
              key={tab.key}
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
            placeholder="Search team, match or ground"
            className="h-8 w-full rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] pl-8 pr-3 text-xs focus:border-[#173D30] focus:outline-none"
          />
        </div>
      </div>

      <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />

      <div className="overflow-x-auto rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
        {loading ? (
          <div className="px-5 py-12 text-center text-xs text-[var(--text-secondary)]">
            Loading match history...
          </div>
        ) : matches.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-semibold">No completed matches yet</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Finished matches will appear here automatically with printable scorecards.
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-[var(--border-default)] bg-[var(--surface-muted)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Match & Ground</th>
                <th className="px-4 py-2.5">Final Scores</th>
                <th className="px-4 py-2.5">Result</th>
                <th className="px-4 py-2.5 text-right">Reports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {matches.map((match) => (
                <tr key={match.publicId} className="align-top">
                  <td className="tabular-score whitespace-nowrap px-4 py-3 text-[var(--text-secondary)]">
                    {formatMatchDate(match.matchDate)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold">{match.name}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      {match.ground} • {match.oversPerInnings} Ov
                    </p>
                  </td>
                  <td className="tabular-score px-4 py-3">
                    <p>
                      <span className="font-semibold">{match.teams.teamA.shortName || match.teams.teamA.name}:</span>{' '}
                      {getTeamScore(match, 'teamA')}
                    </p>
                    <p className="mt-0.5">
                      <span className="font-semibold">{match.teams.teamB.shortName || match.teams.teamB.name}:</span>{' '}
                      {getTeamScore(match, 'teamB')}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      variant={match.status === 'abandoned' ? 'danger' : 'success'}
                      label={match.status}
                    />
                    <p className="mt-1 font-medium">
                      {match.result?.summary || '—'}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/match/${match.publicId}`}
                        className="inline-flex h-8 items-center gap-1 rounded-sm border border-[var(--border-default)] px-2.5 text-[11px] font-semibold hover:bg-[var(--surface-muted)]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Scorecard
                      </Link>
                      <Link
                        to={`/match/${match.publicId}/report`}
                        className="inline-flex h-8 items-center gap-1 rounded-sm bg-[#173D30] px-2.5 text-[11px] font-semibold text-[#F5F7F4] hover:bg-[#245744]"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#B9E889]" />
                        PDF
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
