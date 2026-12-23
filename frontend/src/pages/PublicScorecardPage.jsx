import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Printer, RefreshCw, Share2 } from 'lucide-react';
import { fetchPublicScorecard } from '../lib/publicApi.js';
import { formatMatchDate, getPublicMatchUrl } from '../lib/constants.js';
import { useLiveMatchSocket } from '../hooks/useLiveMatchSocket.js';
import { BallChip } from '../components/ui/BallChip.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';
import { ScorecardTables } from '../components/scorecard/ScorecardTables.jsx';

export function PublicScorecardPage() {
  const { publicId } = useParams();
  const [data, setData] = useState(null);
  const [selectedInnings, setSelectedInnings] = useState(null);
  const [activeTab, setActiveTab] = useState('scorecard'); // 'scorecard' | 'commentary'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await fetchPublicScorecard(publicId);
      setData(result);
      if (result.innings?.length) {
        setSelectedInnings((prev) =>
          prev && result.innings.some((i) => i.inningsNumber === prev)
            ? prev
            : result.innings[result.innings.length - 1].inningsNumber
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [publicId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLiveUpdate = useCallback((snapshot) => {
    setData(snapshot);
    setLoading(false);
    if (snapshot.innings?.length) {
      setSelectedInnings((prev) =>
        prev && snapshot.innings.some((i) => i.inningsNumber === prev)
          ? prev
          : snapshot.innings[snapshot.innings.length - 1].inningsNumber
      );
    }
  }, []);

  const socketStatus = useLiveMatchSocket(publicId, handleLiveUpdate);

  const match = data?.match;
  const inningsList = data?.innings || [];
  const currentInnings =
    inningsList.find((i) => i.status === 'in_progress') || inningsList[inningsList.length - 1] || null;
  const viewedInnings =
    inningsList.find((i) => i.inningsNumber === selectedInnings) || currentInnings;

  const groupedCommentary = useMemo(() => {
    const items = [...(viewedInnings?.commentary || [])].reverse();
    const groups = new Map();
    for (const ball of items) {
      const key = ball.overNumber;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(ball);
    }
    return [...groups.entries()];
  }, [viewedInnings]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(getPublicMatchUrl(publicId));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  function handleWhatsAppShare() {
    if (!match) return;
    const url = getPublicMatchUrl(publicId);
    const scoreText = currentInnings
      ? `${currentInnings.battingTeamName} ${currentInnings.score.runs}/${currentInnings.score.wickets} (${currentInnings.score.oversDisplay})`
      : `${match.teams.teamA.name} vs ${match.teams.teamB.name}`;
    const text = encodeURIComponent(`Live Score — ${match.name}: ${scoreText}\n${url}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-[var(--text-secondary)]">
        Loading live scorecard...
      </div>
    );
  }

  if (!match) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10">
        <AlertBanner variant="error" message={error || 'Match not found'} />
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to matches
        </Link>
      </div>
    );
  }

  const lastSix = (currentInnings?.recentBalls || []).slice(-6);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Matches
        </Link>

        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-[11px] font-semibold ${
              socketStatus === 'live'
                ? 'border-[#16875B]/30 bg-[#16875B]/10 text-[#16875B] dark:text-[#6EE7B7]'
                : 'border-[var(--border-default)] bg-[var(--surface-panel)] text-[var(--text-secondary)]'
            }`}
            title="Real-time WebSocket status"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                socketStatus === 'live'
                  ? 'bg-[#16875B] dark:bg-[#22A874]'
                  : socketStatus === 'reconnecting'
                    ? 'bg-[#B07A22]'
                    : 'bg-[var(--text-secondary)]'
              }`}
            />
            {socketStatus === 'live'
              ? 'Live Sync'
              : socketStatus === 'reconnecting'
                ? 'Reconnecting'
                : 'Polling Off'}
          </span>
          <button
            type="button"
            onClick={load}
            title="Refresh scorecard"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[var(--border-default)] bg-[var(--surface-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[var(--border-default)] bg-[var(--surface-panel)] px-2.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#16875B]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
          <Link
            to={`/match/${publicId}/report`}
            title="Printable scorecard / Save PDF"
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[var(--border-default)] bg-[var(--surface-panel)] px-2.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">PDF</span>
          </Link>
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-[#173D30] px-3 text-xs font-semibold text-[#F5F7F4] hover:bg-[#245744]"
          >
            <Share2 className="h-3.5 w-3.5 text-[#B9E889]" />
            WhatsApp
          </button>
        </div>
      </div>

      {/* Hero Scoreboard */}
      <section className="overflow-hidden rounded-md border border-[#173D30] bg-[#173D30] text-[#F5F7F4]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-[11px] sm:px-6">
          <span className="truncate text-[#D7E2DC]">
            {match.name} • {match.ground} • {formatMatchDate(match.matchDate)}
          </span>
          <div className="flex items-center gap-2">
            {currentInnings?.isPowerplay && (
              <span className="tabular-score rounded-sm border border-[#B9E889]/50 bg-[#B9E889]/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-[#B9E889]">
                PP • {currentInnings.powerplayOvers} Ov
              </span>
            )}
            {currentInnings?.freeHitActive && (
              <span className="rounded-sm bg-[#B9E889] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-[#101B17]">
                Free Hit
              </span>
            )}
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
        </div>

        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#B9E889]">
                {currentInnings
                  ? currentInnings.battingTeamName
                  : `${match.teams.teamA.name} vs ${match.teams.teamB.name}`}
              </p>
              <div className="tabular-score mt-1 flex items-baseline gap-3">
                <span className="text-4xl font-extrabold leading-none tracking-[-0.03em] sm:text-5xl">
                  {currentInnings
                    ? `${currentInnings.score.runs}/${currentInnings.score.wickets}`
                    : '—'}
                </span>
                {currentInnings && (
                  <span className="text-lg font-semibold text-[#D7E2DC]">
                    ({currentInnings.score.oversDisplay} / {match.oversPerInnings})
                  </span>
                )}
              </div>
              {match.toss?.winnerKey && (
                <p className="mt-2 text-xs text-[#C6D5CD]">
                  Toss: {match.teams[match.toss.winnerKey]?.name} opted to {match.toss.decision}
                </p>
              )}
            </div>

            {currentInnings && (
              <div className="tabular-score space-y-0.5 text-left text-xs sm:text-right">
                <p className="text-[#C6D5CD]">
                  CRR{' '}
                  <span className="font-bold text-white">
                    {Number(currentInnings.score.runRate || 0).toFixed(2)}
                  </span>
                </p>
                {currentInnings.target && (
                  <>
                    <p className="text-[#C6D5CD]">
                      Target{' '}
                      <span className="font-bold text-[#B9E889]">{currentInnings.target}</span>
                    </p>
                    {currentInnings.status === 'in_progress' && (
                      <p className="text-[#D7E2DC]">
                        Need {currentInnings.runsRequired} off {currentInnings.ballsRemaining} balls
                        (RRR {Number(currentInnings.requiredRunRate || 0).toFixed(2)})
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {match.result?.summary && (
            <div className="mt-4 rounded-sm bg-white/10 px-3.5 py-2 text-xs font-bold text-[#B9E889]">
              {match.result.summary}
            </div>
          )}
        </div>
      </section>

      {/* Live Crease & Last 6 */}
      {currentInnings?.status === 'in_progress' && (
        <section className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
          <div className="grid grid-cols-1 divide-y divide-[var(--border-default)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Striker
              </p>
              <p className="mt-0.5 text-sm font-bold">
                {currentInnings.striker?.name || '—'}*
              </p>
              <p className="tabular-score text-xs text-[var(--text-secondary)]">
                {currentInnings.striker
                  ? `${currentInnings.striker.runs} (${currentInnings.striker.balls}) • SR ${Number(currentInnings.striker.strikeRate || 0).toFixed(1)}`
                  : '—'}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Non-Striker
              </p>
              <p className="mt-0.5 text-sm font-bold">
                {currentInnings.nonStriker?.name || '—'}
              </p>
              <p className="tabular-score text-xs text-[var(--text-secondary)]">
                {currentInnings.nonStriker
                  ? `${currentInnings.nonStriker.runs} (${currentInnings.nonStriker.balls})`
                  : '—'}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Bowler
              </p>
              <p className="mt-0.5 text-sm font-bold">
                {currentInnings.currentBowler?.name || '—'}
              </p>
              <p className="tabular-score text-xs text-[var(--text-secondary)]">
                {currentInnings.currentBowler
                  ? `${currentInnings.currentBowler.wickets}-${currentInnings.currentBowler.runsConceded} (${currentInnings.currentBowler.oversDisplay}) • Econ ${Number(currentInnings.currentBowler.economy || 0).toFixed(2)}`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-default)] bg-[var(--surface-canvas)] px-4 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              Last 6
            </span>
            {lastSix.length === 0 ? (
              <span className="text-xs text-[var(--text-secondary)]">Waiting for first ball</span>
            ) : (
              lastSix.map((ball) => <BallChip key={ball.sequence} ball={ball} size="sm" />)
            )}
          </div>
        </section>
      )}

      {/* Innings & View Tabs */}
      {inningsList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] p-2">
          <div className="flex items-center gap-1">
            {inningsList.map((inn) => (
              <button
                key={inn.inningsNumber}
                type="button"
                onClick={() => setSelectedInnings(inn.inningsNumber)}
                className={`h-8 rounded-sm px-3 text-xs font-semibold transition-colors ${
                  viewedInnings?.inningsNumber === inn.inningsNumber
                    ? 'bg-[#173D30] text-[#F5F7F4]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {inn.battingTeamShortName || inn.battingTeamName}{' '}
                <span className="tabular-score opacity-80">
                  {inn.score.runs}/{inn.score.wickets}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {[
              { key: 'scorecard', label: 'Scorecard' },
              { key: 'commentary', label: 'Commentary' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`h-8 rounded-sm px-3 text-xs font-semibold transition-colors ${
                  activeTab === t.key
                    ? 'bg-[var(--surface-muted)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'scorecard' ? (
        <ScorecardTables innings={viewedInnings} />
      ) : (
        <section className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
          <div className="border-b border-[var(--border-default)] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em]">
            Ball-by-Ball Commentary
          </div>
          {groupedCommentary.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
              No deliveries bowled yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-default)]">
              {groupedCommentary.map(([overNum, overBalls]) => (
                <div key={overNum}>
                  <div className="flex items-center justify-between bg-[var(--surface-muted)] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    <span className="tabular-score">Over {overNum + 1}</span>
                    {overBalls.some((b) => b.isMaidenOver) && (
                      <span className="text-[#16875B] dark:text-[#6EE7B7]">Maiden</span>
                    )}
                  </div>
                  <ul className="divide-y divide-[var(--border-default)]">
                    {overBalls.map((ball) => (
                      <li key={ball.sequence} className="flex items-start gap-3 px-4 py-3">
                        <span className="tabular-score mt-0.5 w-8 shrink-0 text-[11px] font-semibold text-[var(--text-secondary)]">
                          {ball.oversDisplay}
                        </span>
                        <BallChip ball={ball} size="sm" />
                        <p className="text-xs leading-relaxed">{ball.commentary}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
