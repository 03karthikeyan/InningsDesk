import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Copy,
  Edit3,
  Flag,
  Play,
  RefreshCw,
  Undo2,
  UserPlus,
} from 'lucide-react';
import {
  changeBowler,
  changeStriker,
  correctBall,
  endInnings,
  getScorecard,
  recordBall,
  selectNextBatter,
  startInnings,
  undoLastBall,
} from '../lib/scoringApi.js';
import { endMatch } from '../lib/matchApi.js';
import {
  applyOptimisticDelivery,
  applyOptimisticSwapStrike,
} from '../lib/optimisticScoring.js';
import {
  DISMISSAL_OPTIONS,
  EXTRA_OPTIONS,
  getPublicMatchUrl,
} from '../lib/constants.js';
import { BallChip } from '../components/ui/BallChip.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';

export function LiveScoringPage() {
  const { id } = useParams();

  const [scorecard, setScorecard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pendingSync, setPendingSync] = useState(0);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const confirmedRef = useRef(null);
  const queueRef = useRef(Promise.resolve());
  const pendingCountRef = useRef(0);

  // Modals / bottom sheets
  const [startInnOpen, setStartInnOpen] = useState(false);
  const [extraType, setExtraType] = useState(null);
  const [extraRuns, setExtraRuns] = useState(0);
  const [noBallSubType, setNoBallSubType] = useState('bat');
  const [wicketOpen, setWicketOpen] = useState(false);
  const [bowlerOpen, setBowlerOpen] = useState(false);
  const [batterOpen, setBatterOpen] = useState(false);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'undo' | 'end_innings' | 'end_match'

  // Form states for sheets (supports both picking existing players and typing new names live)
  const [openStriker, setOpenStriker] = useState('');
  const [openNonStriker, setOpenNonStriker] = useState('');
  const [openBowler, setOpenBowler] = useState('');

  const [dismissalType, setDismissalType] = useState('caught');
  const [dismissedPlayerId, setDismissedPlayerId] = useState('');
  const [fielderName, setFielderName] = useState('');
  const [wicketRuns, setWicketRuns] = useState(0);
  const [wicketNextBatterName, setWicketNextBatterName] = useState('');

  const [selectedBowlerName, setSelectedBowlerName] = useState('');
  const [selectedBatterName, setSelectedBatterName] = useState('');

  const [corrDeliveryType, setCorrDeliveryType] = useState('normal');
  const [corrRuns, setCorrRuns] = useState(0);
  const [corrReason, setCorrReason] = useState('');

  const loadScorecard = useCallback(async () => {
    setError('');
    try {
      const data = await getScorecard(id);
      confirmedRef.current = data;
      if (pendingCountRef.current === 0) {
        setScorecard(data);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadScorecard();
  }, [loadScorecard]);

  const match = scorecard?.match;
  const state = scorecard?.state;
  const activeInnings = useMemo(() => {
    if (!scorecard?.innings?.length) return null;
    return (
      scorecard.innings.find((i) => i.status === 'in_progress') ||
      scorecard.innings[scorecard.innings.length - 1]
    );
  }, [scorecard]);

  const nextInningsNumber = (scorecard?.innings?.length || 0) + 1;
  const canStartInnings =
    match?.status === 'live' &&
    (!activeInnings || activeInnings.status === 'completed') &&
    nextInningsNumber <= 2;

  const battingTeamKey = useMemo(() => {
    if (activeInnings?.status === 'in_progress') return activeInnings.battingTeamKey;
    if (!match?.toss?.winnerKey) return 'teamA';
    const first =
      match.toss.decision === 'bat'
        ? match.toss.winnerKey
        : match.toss.winnerKey === 'teamA'
          ? 'teamB'
          : 'teamA';
    return nextInningsNumber === 1 ? first : first === 'teamA' ? 'teamB' : 'teamA';
  }, [activeInnings, match, nextInningsNumber]);

  const bowlingTeamKey = battingTeamKey === 'teamA' ? 'teamB' : 'teamA';
  const battingPlayers = useMemo(
    () => (match?.teams?.[battingTeamKey]?.players || []).filter((p) => p.isPlayingXI),
    [match, battingTeamKey]
  );
  const bowlingPlayers = useMemo(
    () => (match?.teams?.[bowlingTeamKey]?.players || []).filter((p) => p.isPlayingXI),
    [match, bowlingTeamKey]
  );

  const eligibleNextBatters = useMemo(() => {
    if (!activeInnings) return battingPlayers;
    const outIds = new Set(
      (activeInnings.battingCard || []).filter((b) => b.isOut).map((b) => b.playerId)
    );
    const creaseIds = new Set(
      [activeInnings.striker?.playerId, activeInnings.nonStriker?.playerId].filter(Boolean)
    );
    return battingPlayers.filter((p) => !outIds.has(p._id) && !creaseIds.has(p._id));
  }, [activeInnings, battingPlayers]);

  const lastSixBalls = (activeInnings?.recentBalls || []).slice(-6);
  const scoringReady =
    match?.status === 'live' &&
    activeInnings?.status === 'in_progress' &&
    !activeInnings?.needsNextBatter &&
    !activeInnings?.needsNextBowler;

  async function runAction(fn, after) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      // Wait for any rapid optimistic deliveries in flight so sequence stays exact
      await queueRef.current;
      const result = await fn();
      if (result?.scorecard) {
        confirmedRef.current = result.scorecard;
        setScorecard(result.scorecard);
      } else {
        await loadScorecard();
      }
      after?.(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function enqueueOptimisticDelivery(payload) {
    setError('');
    setScorecard((prev) => applyOptimisticDelivery(prev, payload));

    pendingCountRef.current += 1;
    setPendingSync(pendingCountRef.current);

    queueRef.current = queueRef.current
      .then(() => recordBall(id, payload))
      .then((result) => {
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
        setPendingSync(pendingCountRef.current);
        if (result?.scorecard) {
          confirmedRef.current = result.scorecard;
          if (pendingCountRef.current === 0) {
            setScorecard(result.scorecard);
          }
        }
      })
      .catch((err) => {
        pendingCountRef.current = 0;
        setPendingSync(0);
        if (confirmedRef.current) {
          setScorecard(confirmedRef.current);
        }
        setError(err.message || 'Could not save delivery — rolled back');
      });
  }

  function handleRunTap(runs) {
    if (!scoringReady || busy) return;
    enqueueOptimisticDelivery({ deliveryType: 'normal', runs });
  }

  function handleExtraSubmit() {
    if (!extraType) return;
    const payload =
      extraType === 'wide'
        ? { deliveryType: 'wide', extraRuns }
        : extraType === 'no_ball'
          ? { deliveryType: 'no_ball', noBallSubType, runs: extraRuns }
          : { deliveryType: extraType, runs: extraRuns };

    // Close sheet & update score immediately (0ms)
    setExtraType(null);
    setExtraRuns(0);
    setNoBallSubType('bat');
    enqueueOptimisticDelivery(payload);
  }

  function handleSwapStrike() {
    if (busy || !activeInnings?.nonStriker) return;
    setScorecard((prev) => applyOptimisticSwapStrike(prev));
    pendingCountRef.current += 1;
    setPendingSync(pendingCountRef.current);
    queueRef.current = queueRef.current
      .then(() => changeStriker(id))
      .then(() => {
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
        setPendingSync(pendingCountRef.current);
        if (confirmedRef.current) {
          confirmedRef.current = applyOptimisticSwapStrike(confirmedRef.current);
        }
      })
      .catch((err) => {
        pendingCountRef.current = 0;
        setPendingSync(0);
        if (confirmedRef.current) setScorecard(confirmedRef.current);
        setError(err.message);
      });
  }

  function openWicketSheet() {
    setDismissalType(activeInnings?.freeHitActive ? 'run_out' : 'caught');
    setDismissedPlayerId(activeInnings?.striker?.playerId || '');
    setFielderName('');
    setWicketRuns(0);
    setWicketNextBatterName('');
    setWicketOpen(true);
  }

  function handleWicketSubmit(e) {
    e.preventDefault();
    runAction(
      () =>
        recordBall(id, {
          deliveryType: 'normal',
          runs: Number(wicketRuns) || 0,
          wicket: {
            isWicket: true,
            dismissalType,
            dismissedPlayerId: dismissedPlayerId || undefined,
            fielderName: fielderName.trim() || null,
          },
          nextBatterName: wicketNextBatterName.trim() || null,
        }),
      () => setWicketOpen(false)
    );
  }

  function handleOpenStartInnings() {
    setOpenStriker(battingPlayers[0]?.name || '');
    setOpenNonStriker(battingPlayers[1]?.name || '');
    setOpenBowler(bowlingPlayers[0]?.name || '');
    setStartInnOpen(true);
  }

  function handleStartInningsSubmit(e) {
    e.preventDefault();
    runAction(
      () =>
        startInnings(id, {
          strikerName: openStriker.trim(),
          nonStrikerName: openNonStriker.trim(),
          bowlerName: openBowler.trim(),
        }),
      () => setStartInnOpen(false)
    );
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
        Loading scoring console...
      </div>
    );
  }

  if (!match) {
    return <AlertBanner variant="error" message={error || 'Match not found'} />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-6">
      <datalist id="batting-squad-list">
        {battingPlayers.map((p) => (
          <option key={p._id} value={p.name} />
        ))}
      </datalist>
      <datalist id="bowling-squad-list">
        {bowlingPlayers.map((p) => (
          <option key={p._id} value={p.name} />
        ))}
      </datalist>
      <datalist id="eligible-batters-list">
        {eligibleNextBatters.map((p) => (
          <option key={p._id} value={p.name} />
        ))}
      </datalist>

      {/* Compact top navigation bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/matches/${id}/manage`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Setup
        </Link>

        <div className="flex items-center gap-1.5">
          {pendingSync > 0 && (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[#16875B]/30 bg-[#16875B]/10 px-2 text-[10px] font-semibold text-[#16875B] dark:text-[#6EE7B7]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
              Saving ({pendingSync})
            </span>
          )}
          <button
            type="button"
            onClick={loadScorecard}
            title="Refresh snapshot"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={copyShare}
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[var(--border-default)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#16875B]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Share'}
          </button>
        </div>
      </div>

      {/* Authoritative Scoreboard Header */}
      <section className="overflow-hidden rounded-md border border-[#173D30] bg-[#173D30] text-[#F5F7F4]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px]">
          <span className="truncate font-semibold uppercase tracking-[0.06em] text-[#D7E2DC]">
            {match.name}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {activeInnings?.isPowerplay && (
              <span className="tabular-score rounded-sm border border-[#B9E889]/50 bg-[#B9E889]/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em] text-[#B9E889]">
                PP • {activeInnings.powerplayOvers} Ov
              </span>
            )}
            {activeInnings?.freeHitActive && (
              <span className="rounded-sm bg-[#B9E889] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em] text-[#101B17]">
                Free Hit
              </span>
            )}
            <StatusBadge
              variant={match.status === 'live' ? 'live' : match.status === 'completed' ? 'success' : 'neutral'}
              label={match.status}
            />
          </div>
        </div>

        <div className="px-4 py-3.5 sm:px-5">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold uppercase tracking-[0.06em] text-[#B9E889]">
                {activeInnings
                  ? `${activeInnings.battingTeamName} • Innings ${activeInnings.inningsNumber}`
                  : `${match.teams.teamA.name} vs ${match.teams.teamB.name}`}
              </p>
              <div className="tabular-score mt-1 flex items-baseline gap-2.5">
                <span className="text-4xl font-extrabold leading-none tracking-[-0.03em] sm:text-[42px]">
                  {activeInnings?.score.runs ?? 0}/{activeInnings?.score.wickets ?? 0}
                </span>
                <span className="text-lg font-semibold text-[#D7E2DC]">
                  ({activeInnings?.score.oversDisplay ?? '0.0'} / {match.oversPerInnings})
                </span>
              </div>
            </div>

            <div className="tabular-score text-right text-xs">
              <p className="text-[#B8CCC2]">
                CRR <span className="font-bold text-white">{(activeInnings?.score.runRate ?? 0).toFixed(2)}</span>
              </p>
              {activeInnings?.target && (
                <>
                  <p className="mt-0.5 text-[#B8CCC2]">
                    TGT <span className="font-bold text-[#B9E889]">{activeInnings.target}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#D7E2DC]">
                    Need {activeInnings.runsRequired} off {activeInnings.ballsRemaining}b (RRR{' '}
                    {(activeInnings.requiredRunRate ?? 0).toFixed(2)})
                  </p>
                </>
              )}
            </div>
          </div>

          {match.result?.summary && (
            <div className="mt-3 rounded-sm bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#B9E889]">
              {match.result.summary}
            </div>
          )}
        </div>
      </section>

      <AlertBanner variant="error" message={error} onDismiss={() => setError('')} />

      {/* Match not live / Start innings prompts */}
      {match.status === 'upcoming' && (
        <div className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] p-4 text-center">
          <p className="text-sm font-semibold">This match has not started yet.</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Confirm Playing XI and toss on the setup screen to begin live scoring.
          </p>
          <Link to={`/matches/${id}/manage`} className="mt-3 inline-block">
            <Button size="sm">Open Match Setup</Button>
          </Link>
        </div>
      )}

      {canStartInnings && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-md border border-[#173D30]/35 bg-[#173D30]/6 p-4 sm:flex-row sm:items-center dark:bg-[#173D30]/40">
          <div>
            <p className="text-sm font-bold">
              Ready to start Innings {nextInningsNumber}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Select the opening batters ({match.teams[battingTeamKey]?.name}) and bowler (
              {match.teams[bowlingTeamKey]?.name}).
            </p>
          </div>
          <Button size="sm" onClick={handleOpenStartInnings}>
            <Play className="h-3.5 w-3.5 fill-current" />
            Start Innings {nextInningsNumber}
          </Button>
        </div>
      )}

      {/* Pending Next Batter / Bowler Gates */}
      {activeInnings?.status === 'in_progress' && activeInnings.needsNextBatter && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#D94343]/40 bg-[#D94343]/8 px-4 py-3">
          <span className="text-xs font-bold text-[#B52F2F] dark:text-[#FCA5A5]">
            Wicket fallen — select the next batter to continue.
          </span>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setSelectedBatterName(eligibleNextBatters[0]?.name || '');
              setBatterOpen(true);
            }}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Next Batter
          </Button>
        </div>
      )}

      {activeInnings?.status === 'in_progress' && activeInnings.needsNextBowler && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#173D30]/35 bg-[#173D30]/8 px-4 py-3">
          <span className="text-xs font-bold text-[#173D30] dark:text-[#B9E889]">
            Over complete — select the next bowler.
          </span>
          <Button
            size="sm"
            onClick={() => {
              const other = bowlingPlayers.find(
                (p) => p._id !== activeInnings.currentBowler?.playerId
              );
              setSelectedBowlerName(other?.name || '');
              setBowlerOpen(true);
            }}
          >
            Select Bowler
          </Button>
        </div>
      )}

      {/* Active Crease & Bowler Strip */}
      {activeInnings && (
        <section className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
          <div className="grid grid-cols-2 divide-x divide-[var(--border-default)] border-b border-[var(--border-default)]">
            <div className="px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#16875B] dark:bg-[#B9E889]" />
                <span className="truncate text-xs font-bold">
                  {activeInnings.striker?.name || '—'}*
                </span>
              </div>
              <p className="tabular-score mt-0.5 pl-3.5 text-sm font-bold">
                {activeInnings.striker
                  ? `${activeInnings.striker.runs} (${activeInnings.striker.balls})`
                  : '—'}
              </p>
            </div>

            <div className="px-3.5 py-2.5">
              <p className="truncate text-xs font-medium text-[var(--text-secondary)]">
                {activeInnings.nonStriker?.name || '—'}
              </p>
              <p className="tabular-score mt-0.5 text-sm font-semibold text-[var(--text-secondary)]">
                {activeInnings.nonStriker
                  ? `${activeInnings.nonStriker.runs} (${activeInnings.nonStriker.balls})`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Bowler
              </span>
              <p className="truncate text-xs font-bold">
                {activeInnings.currentBowler?.name || '—'}{' '}
                {activeInnings.currentBowler && (
                  <span className="tabular-score font-semibold text-[var(--text-secondary)]">
                    {activeInnings.currentBowler.wickets}-
                    {activeInnings.currentBowler.runsConceded} (
                    {activeInnings.currentBowler.oversDisplay})
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {lastSixBalls.length === 0 ? (
                <span className="text-[11px] text-[var(--text-secondary)]">No balls yet</span>
              ) : (
                lastSixBalls.map((ball) => <BallChip key={ball.sequence} ball={ball} size="sm" />)
              )}
            </div>
          </div>
        </section>
      )}

      {/* One-Handed Touch Scoring Pad */}
      {activeInnings?.status === 'in_progress' && (
        <section className="space-y-2.5 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] p-3 sm:p-4">
          {/* Primary Runs Grid — stays instant & never locks during background save */}
          <div className="grid grid-cols-4 gap-2">
            {[0, 1, 2, 3, 4, 5, 6].map((runs) => (
              <button
                key={runs}
                type="button"
                disabled={!scoringReady || busy}
                onClick={() => handleRunTap(runs)}
                className={`tabular-score flex h-14 touch-manipulation select-none items-center justify-center rounded-sm border text-xl font-extrabold transition-transform active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40 ${
                  runs === 6
                    ? 'border-[#173D30] bg-[#173D30] text-[#B9E889] hover:bg-[#245744]'
                    : runs === 4
                      ? 'border-[#16875B]/50 bg-[#16875B]/12 text-[#16875B] hover:bg-[#16875B]/20 dark:text-[#6EE7B7]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                {runs}
              </button>
            ))}

            <button
              type="button"
              disabled={!scoringReady || busy}
              onClick={openWicketSheet}
              className="flex h-14 touch-manipulation select-none items-center justify-center rounded-sm border border-[#D94343] bg-[#D94343] text-xs font-extrabold uppercase tracking-[0.06em] text-white transition-transform hover:bg-[#BF3535] active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Wicket
            </button>
          </div>

          {/* Extras Row */}
          <div className="grid grid-cols-5 gap-1.5">
            {EXTRA_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={!scoringReady || busy}
                onClick={() => {
                  setExtraType(opt.value);
                  setExtraRuns(opt.value === 'penalty' ? 5 : opt.value === 'bye' || opt.value === 'leg_bye' ? 1 : 0);
                  setNoBallSubType('bat');
                }}
                className="flex h-11 flex-col items-center justify-center rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] text-[11px] font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>{opt.short}</span>
                <span className="text-[9px] font-medium text-[var(--text-secondary)]">
                  {opt.label}
                </span>
              </button>
            ))}
          </div>

          {/* Secondary Scorer Controls */}
          <div className="grid grid-cols-3 gap-1.5 border-t border-[var(--border-default)] pt-2.5 sm:grid-cols-6">
            <button
              type="button"
              disabled={busy || !activeInnings.nonStriker}
              onClick={handleSwapStrike}
              className="flex h-9 items-center justify-center gap-1 rounded-sm border border-[var(--border-default)] text-[11px] font-semibold hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              <ArrowLeftRight className="h-3 w-3" />
              Strike
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSelectedBowlerName(activeInnings.currentBowler?.name || bowlingPlayers[0]?.name || '');
                setBowlerOpen(true);
              }}
              className="flex h-9 items-center justify-center rounded-sm border border-[var(--border-default)] text-[11px] font-semibold hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              Bowler
            </button>
            <button
              type="button"
              disabled={busy || (activeInnings.commentary?.length || 0) === 0}
              onClick={() => setConfirmAction('undo')}
              className="flex h-9 items-center justify-center gap-1 rounded-sm border border-[var(--border-default)] text-[11px] font-semibold hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              <Undo2 className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              disabled={busy || (activeInnings.commentary?.length || 0) === 0}
              onClick={() => {
                const last = activeInnings.commentary[activeInnings.commentary.length - 1];
                setCorrDeliveryType(last?.deliveryType || 'normal');
                setCorrRuns(last?.totalRuns || 0);
                setCorrReason('');
                setCorrectOpen(true);
              }}
              className="flex h-9 items-center justify-center gap-1 rounded-sm border border-[var(--border-default)] text-[11px] font-semibold hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              <Edit3 className="h-3 w-3" />
              Correct
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmAction('end_innings')}
              className="flex h-9 items-center justify-center gap-1 rounded-sm border border-[var(--border-default)] text-[11px] font-semibold hover:bg-[var(--surface-muted)] disabled:opacity-40"
            >
              <Flag className="h-3 w-3" />
              End Inn.
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmAction('end_match')}
              className="flex h-9 items-center justify-center rounded-sm border border-[#D94343]/40 text-[11px] font-semibold text-[#D94343] hover:bg-[#D94343]/10 disabled:opacity-40 dark:text-[#FCA5A5]"
            >
              End Match
            </button>
          </div>
        </section>
      )}

      {/* Compact Recent Commentary */}
      {activeInnings && (activeInnings.commentary?.length || 0) > 0 && (
        <section className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
          <div className="border-b border-[var(--border-default)] px-4 py-2.5 text-xs font-bold">
            Recent Deliveries
          </div>
          <ul className="divide-y divide-[var(--border-default)]">
            {[...activeInnings.commentary]
              .reverse()
              .slice(0, 8)
              .map((item) => (
                <li key={item.sequence} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className="tabular-score mt-0.5 w-8 shrink-0 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {item.oversDisplay}
                  </span>
                  <BallChip ball={item} size="sm" />
                  <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                    {item.commentary}
                  </p>
                </li>
              ))}
          </ul>
        </section>
      )}

      {/* Start Innings Modal — type any player name or pick from suggestions */}
      <Modal
        open={startInnOpen}
        onClose={() => setStartInnOpen(false)}
        title={`Start Innings ${nextInningsNumber}`}
        subtitle={`${match.teams[battingTeamKey]?.name} batting — type names directly or pick from list`}
      >
        <form onSubmit={handleStartInningsSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold">Striker Name</label>
            <input
              type="text"
              required
              list="batting-squad-list"
              value={openStriker}
              onChange={(e) => setOpenStriker(e.target.value)}
              placeholder="Type striker name"
              className="mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold">Non-Striker Name</label>
            <input
              type="text"
              required
              list="batting-squad-list"
              value={openNonStriker}
              onChange={(e) => setOpenNonStriker(e.target.value)}
              placeholder="Type non-striker name"
              className="mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold">Opening Bowler Name</label>
            <input
              type="text"
              required
              list="bowling-squad-list"
              value={openBowler}
              onChange={(e) => setOpenBowler(e.target.value)}
              placeholder="Type bowler name"
              className="mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setStartInnOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              Begin Play
            </Button>
          </div>
        </form>
      </Modal>

      {/* Extra Delivery Modal */}
      <Modal
        open={Boolean(extraType)}
        onClose={() => setExtraType(null)}
        title={`Record ${EXTRA_OPTIONS.find((o) => o.value === extraType)?.label || 'Extra'}`}
        subtitle={
          extraType === 'wide'
            ? 'Additional runs taken on top of wide penalty'
            : extraType === 'no_ball'
              ? 'Runs scored off this no-ball (bat / bye / leg-bye)'
              : 'Select runs scored'
        }
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          {extraType === 'no_ball' && (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { key: 'bat', label: 'Off Bat' },
                { key: 'bye', label: 'Bye' },
                { key: 'leg_bye', label: 'Leg Bye' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setNoBallSubType(t.key)}
                  className={`h-9 rounded-sm border text-xs font-semibold ${
                    noBallSubType === t.key
                      ? 'border-[#173D30] bg-[#173D30] text-[#B9E889]'
                      : 'border-[var(--border-default)] bg-[var(--surface-canvas)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-4 gap-2">
            {(extraType === 'penalty' ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setExtraRuns(r)}
                className={`tabular-score h-12 rounded-sm border text-base font-bold ${
                  extraRuns === r
                    ? 'border-[#173D30] bg-[#173D30] text-[#B9E889]'
                    : 'border-[var(--border-default)] bg-[var(--surface-canvas)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setExtraType(null)}>
              Cancel
            </Button>
            <Button size="sm" loading={busy} onClick={handleExtraSubmit}>
              Record Delivery
            </Button>
          </div>
        </div>
      </Modal>

      {/* Wicket Modal */}
      <Modal
        open={wicketOpen}
        onClose={() => setWicketOpen(false)}
        title="Record Wicket"
        subtitle={
          activeInnings?.freeHitActive
            ? 'Free hit active: only run out, retired out, or obstructing field allowed'
            : undefined
        }
      >
        <form onSubmit={handleWicketSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {DISMISSAL_OPTIONS.map((d) => (
              <button
                key={d.value}
                type="button"
                onClick={() => setDismissalType(d.value)}
                className={`h-9 rounded-sm border px-2 text-xs font-semibold ${
                  dismissalType === d.value
                    ? 'border-[#D94343] bg-[#D94343] text-white'
                    : 'border-[var(--border-default)] bg-[var(--surface-canvas)]'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold">Dismissed Batter</label>
              <select
                value={dismissedPlayerId}
                onChange={(e) => setDismissedPlayerId(e.target.value)}
                className="mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
              >
                {activeInnings?.striker && (
                  <option value={activeInnings.striker.playerId}>
                    {activeInnings.striker.name} (Striker)
                  </option>
                )}
                {activeInnings?.nonStriker && (
                  <option value={activeInnings.nonStriker.playerId}>
                    {activeInnings.nonStriker.name} (Non-Striker)
                  </option>
                )}
              </select>
            </div>

            {['caught', 'run_out', 'stumped'].includes(dismissalType) && (
              <div>
                <label className="text-xs font-semibold">
                  {dismissalType === 'caught' ? 'Caught By (Fielder)' : dismissalType === 'stumped' ? 'Stumped By (Keeper)' : 'Run Out By (Fielder)'}
                </label>
                <input
                  type="text"
                  list="bowling-squad-list"
                  value={fielderName}
                  onChange={(e) => setFielderName(e.target.value)}
                  placeholder="Type fielder name (optional)"
                  className="mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold">Runs Completed on Ball</label>
              <input
                type="number"
                min={0}
                max={6}
                value={wicketRuns}
                onChange={(e) => setWicketRuns(e.target.value)}
                className="tabular-score mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold">Next Batter (Optional now)</label>
              <input
                type="text"
                list="eligible-batters-list"
                value={wicketNextBatterName}
                onChange={(e) => setWicketNextBatterName(e.target.value)}
                placeholder="Type next batter name"
                className="mt-1 h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setWicketOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={busy}>
              Confirm Wicket
            </Button>
          </div>
        </form>
      </Modal>

      {/* Select Bowler Modal — type new bowler name or pick existing */}
      <Modal
        open={bowlerOpen}
        onClose={() => setBowlerOpen(false)}
        title="Select Bowler"
        subtitle="Type a new bowler name or pick from the list"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <input
            type="text"
            list="bowling-squad-list"
            value={selectedBowlerName}
            onChange={(e) => setSelectedBowlerName(e.target.value)}
            placeholder="Type bowler name"
            className="h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setBowlerOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!selectedBowlerName.trim()}
              loading={busy}
              onClick={() =>
                runAction(
                  () => changeBowler(id, { bowlerName: selectedBowlerName.trim() }),
                  () => setBowlerOpen(false)
                )
              }
            >
              Set Bowler
            </Button>
          </div>
        </div>
      </Modal>

      {/* Select Next Batter Modal — type new batter name or pick existing */}
      <Modal
        open={batterOpen}
        onClose={() => setBatterOpen(false)}
        title="Select Next Batter"
        subtitle="Type a new batter name or pick from the list"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <input
            type="text"
            list="eligible-batters-list"
            value={selectedBatterName}
            onChange={(e) => setSelectedBatterName(e.target.value)}
            placeholder="Type batter name"
            className="h-10 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setBatterOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!selectedBatterName.trim()}
              loading={busy}
              onClick={() =>
                runAction(
                  () => selectNextBatter(id, { batterName: selectedBatterName.trim() }),
                  () => setBatterOpen(false)
                )
              }
            >
              Send Batter In
            </Button>
          </div>
        </div>
      </Modal>

      {/* Correct Last Delivery Modal */}
      <Modal
        open={correctOpen}
        onClose={() => setCorrectOpen(false)}
        title="Correct Last Delivery"
        subtitle="Changes are logged in the match audit trail."
        maxWidth="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(
              () =>
                correctBall(id, {
                  deliveryType: corrDeliveryType,
                  runs: Number(corrRuns) || 0,
                  reason: corrReason.trim(),
                }),
              () => setCorrectOpen(false)
            );
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="text-xs font-semibold">Delivery Type</label>
            <select
              value={corrDeliveryType}
              onChange={(e) => setCorrDeliveryType(e.target.value)}
              className="mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-sm"
            >
              <option value="normal">Normal</option>
              <option value="wide">Wide</option>
              <option value="no_ball">No-Ball</option>
              <option value="bye">Bye</option>
              <option value="leg_bye">Leg Bye</option>
              <option value="penalty">Penalty</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold">Runs</label>
            <input
              type="number"
              min={0}
              max={12}
              value={corrRuns}
              onChange={(e) => setCorrRuns(e.target.value)}
              className="tabular-score mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold">Reason for Correction</label>
            <input
              required
              minLength={3}
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
              placeholder="e.g. Umpire signalled 4 instead of 6"
              className="mt-1 h-9 w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setCorrectOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              Save Correction
            </Button>
          </div>
        </form>
      </Modal>

      {/* Destructive Confirmations */}
      <ConfirmDialog
        open={confirmAction === 'undo'}
        onClose={() => setConfirmAction(null)}
        title="Undo Last Delivery?"
        message="This voids the previous delivery, restores the exact pre-ball score and batters, and records an audit entry."
        confirmLabel="Undo Ball"
        destructive
        loading={busy}
        onConfirm={() =>
          runAction(() => undoLastBall(id, 'Scorer undo'), () => setConfirmAction(null))
        }
      />

      <ConfirmDialog
        open={confirmAction === 'end_innings'}
        onClose={() => setConfirmAction(null)}
        title="End Current Innings?"
        message="The innings will be marked complete. You can then start the next innings or end the match."
        confirmLabel="End Innings"
        destructive
        loading={busy}
        onConfirm={() =>
          runAction(() => endInnings(id, 'manual'), () => setConfirmAction(null))
        }
      />

      <ConfirmDialog
        open={confirmAction === 'end_match'}
        onClose={() => setConfirmAction(null)}
        title="End Match?"
        message="This concludes the match and locks further routine scoring."
        confirmLabel="End Match"
        destructive
        loading={busy}
        onConfirm={() =>
          runAction(() => endMatch(id, { summary: 'Match ended by scorer' }), () =>
            setConfirmAction(null)
          )
        }
      />
    </div>
  );
}
