import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { OVERS_PRESETS } from '../lib/constants.js';
import { createMatch } from '../lib/matchApi.js';
import { fetchScorers } from '../lib/authApi.js';
import { Button } from '../components/ui/Button.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';

function PlayerEntryList({ label, players, onAdd, onRemove, onToggle }) {
  const [name, setName] = useState('');

  function submitAdd(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName('');
  }

  return (
    <div className="space-y-3 rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">{label}</span>
        <span className="tabular-score text-[11px] text-[var(--text-secondary)]">
          {players.filter((p) => p.isPlayingXI).length} in XI
        </span>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              submitAdd(e);
            }
          }}
          placeholder="Add player name"
          className="h-9 flex-1 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2.5 text-xs focus:border-[#173D30] focus:outline-none"
        />
        <Button size="sm" variant="secondary" onClick={submitAdd}>
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      {players.length > 0 && (
        <ul className="divide-y divide-[var(--border-default)] rounded-sm border border-[var(--border-default)] bg-[var(--surface-panel)]">
          {players.map((p, idx) => (
            <li key={`${p.name}-${idx}`} className="flex items-center justify-between gap-2 px-2.5 py-2">
              <span className="truncate text-xs font-medium">{p.name}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggle(idx, 'isCaptain')}
                  className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold ${
                    p.isCaptain
                      ? 'border-[#173D30] bg-[#173D30] text-[#B9E889]'
                      : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                  }`}
                >
                  C
                </button>
                <button
                  type="button"
                  onClick={() => onToggle(idx, 'isWicketKeeper')}
                  className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold ${
                    p.isWicketKeeper
                      ? 'border-[#245744] bg-[#245744] text-white'
                      : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                  }`}
                >
                  WK
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  aria-label={`Remove ${p.name}`}
                  className="p-1 text-[var(--text-secondary)] hover:text-[#D94343]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CreateMatchPage() {
  const navigate = useNavigate();
  const [scorers, setScorers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [ground, setGround] = useState('');
  const [matchDate, setMatchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [overs, setOvers] = useState(10);
  const [customOvers, setCustomOvers] = useState(false);
  const [playersPerTeam, setPlayersPerTeam] = useState(11);
  const [teamAName, setTeamAName] = useState('');
  const [teamBName, setTeamBName] = useState('');
  const [teamAPlayers, setTeamAPlayers] = useState([]);
  const [teamBPlayers, setTeamBPlayers] = useState([]);
  const [tossWinner, setTossWinner] = useState('');
  const [tossDecision, setTossDecision] = useState('bat');
  const [assignedScorer, setAssignedScorer] = useState('');
  const [rules, setRules] = useState({
    oneTipCatch: false,
    freeHitOnNoBall: true,
    lastManBatting: false,
    powerplayOvers: 0,
    wideRuns: 1,
    noBallRuns: 1,
    boundaryRuns: 4,
    sixRuns: 6,
  });

  useEffect(() => {
    fetchScorers()
      .then((users) => setScorers(users.filter((u) => u.isActive)))
      .catch(() => {});
  }, []);

  function makePlayerHandlers(players, setter) {
    return {
      onAdd: (playerName) =>
        setter((prev) => [
          ...prev,
          { name: playerName, isPlayingXI: true, isCaptain: false, isWicketKeeper: false },
        ]),
      onRemove: (idx) => setter((prev) => prev.filter((_, i) => i !== idx)),
      onToggle: (idx, field) =>
        setter((prev) =>
          prev.map((p, i) => {
            if (field === 'isCaptain' || field === 'isWicketKeeper') {
              return i === idx ? { ...p, [field]: !p[field] } : { ...p, [field]: false };
            }
            return i === idx ? { ...p, [field]: !p[field] } : p;
          })
        ),
    };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        ground: ground.trim(),
        matchDate: new Date(matchDate).toISOString(),
        format: 'tennis_ball',
        oversPerInnings: Number(overs),
        playersPerTeam: Number(playersPerTeam),
        teamA: { name: teamAName.trim(), players: teamAPlayers },
        teamB: { name: teamBName.trim(), players: teamBPlayers },
        toss: tossWinner ? { winnerKey: tossWinner, decision: tossDecision } : null,
        rules: {
          ...rules,
          powerplayOvers: Math.min(Number(overs) || 0, Math.max(0, Number(rules.powerplayOvers) || 0)),
        },
        assignedScorer: assignedScorer || null,
      };
      const match = await createMatch(payload);
      navigate(`/matches/${match.id}/manage`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    'mt-1.5 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#173D30] focus:outline-none';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to dashboard
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-[-0.02em]">Create Match</h1>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] p-4 sm:p-6"
      >
        <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="match-name" className="text-xs font-semibold">
              Match Name
            </label>
            <input
              id="match-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sunday Morning Friendly"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="ground-name" className="text-xs font-semibold">
              Ground Name
            </label>
            <input
              id="ground-name"
              required
              value={ground}
              onChange={(e) => setGround(e.target.value)}
              placeholder="Sector 14 Turf"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="match-date" className="text-xs font-semibold">
              Match Date
            </label>
            <input
              id="match-date"
              type="date"
              required
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-default)] pt-5">
          <span className="text-xs font-semibold">Overs per Innings (Tennis Ball)</span>
          <div className="flex flex-wrap gap-1.5">
            {OVERS_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setOvers(preset);
                  setCustomOvers(false);
                }}
                className={`tabular-score h-9 min-w-11 rounded-sm border px-2.5 text-xs font-bold transition-colors ${
                  !customOvers && Number(overs) === preset
                    ? 'border-[#173D30] bg-[#173D30] text-[#B9E889]'
                    : 'border-[var(--border-default)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {preset}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCustomOvers(true)}
              className={`h-9 rounded-sm border px-3 text-xs font-semibold ${
                customOvers
                  ? 'border-[#173D30] bg-[#173D30] text-[#B9E889]'
                  : 'border-[var(--border-default)] bg-[var(--surface-canvas)] text-[var(--text-primary)]'
              }`}
            >
              Custom
            </button>
          </div>
          {customOvers && (
            <input
              type="number"
              min={1}
              max={50}
              value={overs}
              onChange={(e) => setOvers(e.target.value)}
              className="mt-2 h-9 w-28 rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm tabular-score"
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-default)] pt-5 sm:grid-cols-2">
          <div>
            <label htmlFor="team-a" className="text-xs font-semibold">
              Team A Name
            </label>
            <input
              id="team-a"
              required
              value={teamAName}
              onChange={(e) => setTeamAName(e.target.value)}
              placeholder="Green XI"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="team-b" className="text-xs font-semibold">
              Team B Name
            </label>
            <input
              id="team-b"
              required
              value={teamBName}
              onChange={(e) => setTeamBName(e.target.value)}
              placeholder="Ridge CC"
              className={inputClass}
            />
          </div>

          <PlayerEntryList
            label={`${teamAName || 'Team A'} Squad (Optional now)`}
            players={teamAPlayers}
            {...makePlayerHandlers(teamAPlayers, setTeamAPlayers)}
          />
          <PlayerEntryList
            label={`${teamBName || 'Team B'} Squad (Optional now)`}
            players={teamBPlayers}
            {...makePlayerHandlers(teamBPlayers, setTeamBPlayers)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-default)] pt-5 sm:grid-cols-3">
          <div>
            <label htmlFor="players-per-team" className="text-xs font-semibold">
              Players per Team
            </label>
            <input
              id="players-per-team"
              type="number"
              min={2}
              max={15}
              value={playersPerTeam}
              onChange={(e) => setPlayersPerTeam(e.target.value)}
              className={`${inputClass} tabular-score`}
            />
          </div>

          <div>
            <label htmlFor="toss-winner" className="text-xs font-semibold">
              Toss Winner (Optional)
            </label>
            <select
              id="toss-winner"
              value={tossWinner}
              onChange={(e) => setTossWinner(e.target.value)}
              className={inputClass}
            >
              <option value="">Undecided</option>
              <option value="teamA">{teamAName || 'Team A'}</option>
              <option value="teamB">{teamBName || 'Team B'}</option>
            </select>
          </div>

          <div>
            <label htmlFor="toss-decision" className="text-xs font-semibold">
              Toss Decision
            </label>
            <select
              id="toss-decision"
              disabled={!tossWinner}
              value={tossDecision}
              onChange={(e) => setTossDecision(e.target.value)}
              className={`${inputClass} disabled:opacity-50`}
            >
              <option value="bat">Bat First</option>
              <option value="bowl">Bowl First</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--border-default)] pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-semibold">Local Tennis-Ball Rules</span>
            <div className="w-full sm:w-56">
              <select
                value={assignedScorer}
                onChange={(e) => setAssignedScorer(e.target.value)}
                aria-label="Assign scorer"
                className="h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-xs"
              >
                <option value="">Assign Scorer (Unassigned)</option>
                {scorers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <label className="flex flex-col justify-center gap-1 rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-medium">
              <span className="text-[11px] text-[var(--text-secondary)]">Powerplay Overs</span>
              <input
                type="number"
                min={0}
                max={Number(overs) || 50}
                value={rules.powerplayOvers}
                onChange={(e) =>
                  setRules((prev) => ({
                    ...prev,
                    powerplayOvers: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="tabular-score h-7 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2 text-xs font-bold"
              />
            </label>
            {[
              { key: 'freeHitOnNoBall', label: 'Free hit on no-ball' },
              { key: 'oneTipCatch', label: 'One-tip catch allowed' },
              { key: 'lastManBatting', label: 'Last-man batting' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center gap-2 rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] px-3 py-2.5 text-xs font-medium"
              >
                <input
                  type="checkbox"
                  checked={rules[item.key]}
                  onChange={(e) =>
                    setRules((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#173D30]"
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-default)] pt-5">
          <Link to="/dashboard">
            <Button variant="secondary">Cancel</Button>
          </Link>
          <Button type="submit" loading={submitting}>
            Create Match
          </Button>
        </div>
      </form>
    </div>
  );
}
