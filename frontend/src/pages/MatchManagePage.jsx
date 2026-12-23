import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Play, Plus, Radio } from 'lucide-react';
import { addPlayer, getMatch, startMatch, updatePlayer } from '../lib/matchApi.js';
import { formatMatchDate, getPublicMatchUrl } from '../lib/constants.js';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';

export function MatchManagePage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);

  const [newPlayerA, setNewPlayerA] = useState('');
  const [newPlayerB, setNewPlayerB] = useState('');
  const [tossWinner, setTossWinner] = useState('teamA');
  const [tossDecision, setTossDecision] = useState('bat');
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getMatch(id);
      setMatch(data.match);
      if (data.match.toss?.winnerKey) {
        setTossWinner(data.match.toss.winnerKey);
        setTossDecision(data.match.toss.decision || 'bat');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAddPlayer(teamKey, name, clearFn) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setError('');
    try {
      await addPlayer(id, { teamKey, name: trimmed, isPlayingXI: true });
      clearFn('');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleFlag(player, field) {
    setError('');
    try {
      await updatePlayer(id, player._id, { [field]: !player[field] });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStartMatch() {
    setError('');
    setStarting(true);
    try {
      await startMatch(id, { toss: { winnerKey: tossWinner, decision: tossDecision } });
      setNotice('Match is live. Opening scoring console...');
      navigate(`/matches/${id}/score`);
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  }

  async function copyShare() {
    if (!match) return;
    try {
      await navigator.clipboard.writeText(getPublicMatchUrl(match.publicId));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
        Loading match setup...
      </div>
    );
  }

  if (!match) {
    return <AlertBanner variant="error" message={error || 'Match not found'} />;
  }

  const locked = match.status === 'completed' || match.status === 'abandoned';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-[-0.02em]">
              {match.teams.teamA.name} vs {match.teams.teamB.name}
            </h1>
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
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {match.name} • {match.oversPerInnings} overs • {match.ground} •{' '}
            {formatMatchDate(match.matchDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={copyShare}>
            {copied ? <Check className="h-3.5 w-3.5 text-[#16875B]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Link Copied' : 'Copy Public Link'}
          </Button>
          <Link to={`/matches/${id}/score`}>
            <Button size="sm">
              <Radio className="h-3.5 w-3.5 text-[#B9E889]" />
              {match.status === 'live' ? 'Open Live Scorer' : 'Scoring Console'}
            </Button>
          </Link>
        </div>
      </div>

      <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />
      <AlertBanner variant="success" message={notice} onDismiss={() => setNotice('')} />

      {match.status === 'upcoming' && (
        <div className="flex flex-col gap-3 rounded-md border border-[#173D30]/30 bg-[#173D30]/6 p-4 sm:flex-row sm:items-end sm:justify-between dark:bg-[#173D30]/40">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="setup-toss-winner" className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Toss Winner
              </label>
              <select
                id="setup-toss-winner"
                value={tossWinner}
                onChange={(e) => setTossWinner(e.target.value)}
                className="mt-1 h-9 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-xs font-medium"
              >
                <option value="teamA">{match.teams.teamA.name}</option>
                <option value="teamB">{match.teams.teamB.name}</option>
              </select>
            </div>
            <div>
              <label htmlFor="setup-toss-decision" className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Elected To
              </label>
              <select
                id="setup-toss-decision"
                value={tossDecision}
                onChange={(e) => setTossDecision(e.target.value)}
                className="mt-1 h-9 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 text-xs font-medium"
              >
                <option value="bat">Bat</option>
                <option value="bowl">Bowl</option>
              </select>
            </div>
          </div>

          <Button onClick={handleStartMatch} loading={starting}>
            <Play className="h-3.5 w-3.5 fill-current" />
            Start Match
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[
          { key: 'teamA', team: match.teams.teamA, val: newPlayerA, setVal: setNewPlayerA },
          { key: 'teamB', team: match.teams.teamB, val: newPlayerB, setVal: setNewPlayerB },
        ].map(({ key, team, val, setVal }) => {
          const xiCount = (team.players || []).filter((p) => p.isPlayingXI).length;
          return (
            <section
              key={key}
              className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-3">
                <h2 className="text-sm font-bold">{team.name}</h2>
                <span className="tabular-score text-[11px] font-semibold text-[var(--text-secondary)]">
                  XI: {xiCount} / {match.playersPerTeam}
                </span>
              </div>

              {!locked && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddPlayer(key, val, setVal);
                  }}
                  className="flex gap-2 border-b border-[var(--border-default)] px-4 py-3"
                >
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => setVal(e.target.value)}
                    placeholder={`Add player to ${team.name}`}
                    className="h-9 flex-1 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs focus:border-[#173D30] focus:outline-none"
                  />
                  <Button type="submit" size="sm" variant="secondary">
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>
              )}

              {(team.players || []).length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                  No players pre-added yet — that&apos;s fine. You can add them here or type names directly when starting an innings.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-default)]">
                  {team.players.map((p) => (
                    <li
                      key={p._id}
                      className="flex items-center justify-between gap-2 px-4 py-2.5"
                    >
                      <span className={`truncate text-xs font-medium ${!p.isPlayingXI ? 'opacity-50' : ''}`}>
                        {p.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => handleToggleFlag(p, 'isPlayingXI')}
                          className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-50 ${
                            p.isPlayingXI
                              ? 'border-[#16875B]/40 bg-[#16875B]/10 text-[#16875B] dark:text-[#6EE7B7]'
                              : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                          }`}
                        >
                          XI
                        </button>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => handleToggleFlag(p, 'isCaptain')}
                          className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-50 ${
                            p.isCaptain
                              ? 'border-[#173D30] bg-[#173D30] text-[#B9E889]'
                              : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                          }`}
                        >
                          C
                        </button>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => handleToggleFlag(p, 'isWicketKeeper')}
                          className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-50 ${
                            p.isWicketKeeper
                              ? 'border-[#245744] bg-[#245744] text-white'
                              : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                          }`}
                        >
                          WK
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
