import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Plus, Radio, Search } from 'lucide-react';
import { fetchPublicMatches } from '../lib/publicApi.js';
import { getSocket } from '../lib/socket.js';
import { formatMatchDate } from '../lib/constants.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';

function MatchRow({ match }) {
  const summaries = match.liveState?.inningsSummaries || [];
  const inn1 = summaries.find((i) => i.inningsNumber === 1);
  const inn2 = summaries.find((i) => i.inningsNumber === 2);

  const scoreFor = (teamKey) => {
    const found = inn2?.battingTeamKey === teamKey ? inn2 : inn1?.battingTeamKey === teamKey ? inn1 : null;
    if (!found) return null;
    return `${found.runs}/${found.wickets} (${found.oversDisplay})`;
  };

  const scoreA = scoreFor('teamA');
  const scoreB = scoreFor('teamB');

  return (
    <Link
      to={`/match/${match.publicId}`}
      className="block px-4 py-3.5 transition-colors hover:bg-[var(--surface-canvas)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
          {match.ground} • {match.oversPerInnings} Ov
        </span>
        <StatusBadge
          variant={
            match.status === 'live'
              ? 'live'
              : match.status === 'completed'
                ? 'success'
                : match.status === 'abandoned'
                  ? 'danger'
                  : 'neutral'
          }
          label={match.status}
        />
      </div>

      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate font-semibold">{match.teams.teamA.name}</span>
          <span className="tabular-score shrink-0 font-bold">
            {scoreA || (match.status === 'upcoming' ? '—' : '0/0 (0.0)')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate font-semibold">{match.teams.teamB.name}</span>
          <span className="tabular-score shrink-0 font-bold">
            {scoreB || '—'}
          </span>
        </div>
      </div>

      <p className="mt-2 truncate text-[11px] text-[var(--text-secondary)]">
        {match.result?.summary || `${match.name} • ${formatMatchDate(match.matchDate)}`}
      </p>
    </Link>
  );
}

export function HomePage() {
  const { isAdmin, isAuthenticated } = useAuth();
  const [grouped, setGrouped] = useState({ live: [], upcoming: [], completed: [] });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchPublicMatches({
        search: search.trim() || undefined,
        limit: 30,
      });
      setGrouped(data.grouped || { live: [], upcoming: [], completed: [] });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const socket = getSocket();
    const handleLiveFeed = () => {
      load();
    };
    const handleConnect = () => {
      socket.emit('live:subscribe');
    };

    socket.on('connect', handleConnect);
    socket.on('live:updated', handleLiveFeed);
    if (socket.connected) {
      socket.emit('live:subscribe');
    } else {
      socket.connect();
    }

    return () => {
      socket.emit('live:unsubscribe');
      socket.off('connect', handleConnect);
      socket.off('live:updated', handleLiveFeed);
    };
  }, [load]);

  const sections = [
    {
      id: 'live',
      title: 'Live Matches',
      icon: Radio,
      items: grouped.live,
      emptyText: 'No matches are live right now.',
    },
    {
      id: 'upcoming',
      title: 'Upcoming Matches',
      icon: Calendar,
      items: grouped.upcoming,
      emptyText: 'No upcoming matches scheduled.',
    },
    {
      id: 'completed',
      title: 'Recent Results',
      icon: CheckCircle2,
      items: grouped.completed,
      emptyText: 'No completed matches recorded yet.',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-md border border-[#173D30] bg-[#173D30] px-5 py-6 text-[#F5F7F4] sm:px-7 sm:py-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B9E889]">
              Tennis Ball Cricket Scoring
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-[-0.02em] sm:text-[28px]">
              One scorer on the ground. Live scorecards for everyone else.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#D7E2DC]">
              Follow live local matches, full batting and bowling scorecards, and ball-by-ball
              commentary — no account required.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <Link
                to="/matches/new"
                className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-[#B9E889] px-3.5 text-xs font-bold text-[#101B17] transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Match
              </Link>
            ) : !isAuthenticated ? (
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-sm bg-[#B9E889] px-3.5 text-xs font-bold text-[#101B17] transition-opacity hover:opacity-90"
              >
                Scorer Login
              </Link>
            ) : (
              <Link
                to="/dashboard"
                className="inline-flex h-9 items-center rounded-sm bg-[#B9E889] px-3.5 text-xs font-bold text-[#101B17] transition-opacity hover:opacity-90"
              >
                Open Dashboard
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-bold tracking-[-0.01em]">Match Centre</h2>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team, match, or ground"
            className="h-9 w-full rounded-sm border border-[var(--border-default)] bg-[var(--surface-panel)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#173D30] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-sm border border-[#D94343]/30 bg-[#D94343]/8 px-4 py-2.5 text-xs text-[#B52F2F] dark:text-[#FCA5A5]">
          Unable to load matches: {error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {sections.map(({ id, title, icon: Icon, items, emptyText }) => (
          <div
            key={id}
            className="flex flex-col overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-[var(--text-secondary)]" />
                <h3 className="text-sm font-semibold">{title}</h3>
              </div>
              <span className="tabular-score text-[11px] font-semibold text-[var(--text-secondary)]">
                {items.length}
              </span>
            </div>

            {loading ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                Loading...
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-1 items-center px-4 py-8">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {emptyText}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-default)]">
                {items.map((match) => (
                  <MatchRow key={match.publicId} match={match} />
                ))}
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
