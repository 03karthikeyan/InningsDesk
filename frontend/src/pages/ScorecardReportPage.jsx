import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { fetchPublicScorecard } from '../lib/publicApi.js';
import { formatMatchDate } from '../lib/constants.js';
import { BrandMark } from '../components/BrandMark.jsx';
import { ScorecardTables } from '../components/scorecard/ScorecardTables.jsx';
import { AlertBanner } from '../components/ui/AlertBanner.jsx';
import { Button } from '../components/ui/Button.jsx';

export function ScorecardReportPage() {
  const { publicId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchPublicScorecard(publicId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [publicId]);

  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-[var(--text-secondary)]">
        Preparing printable scorecard report...
      </div>
    );
  }

  if (!data?.match) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10">
        <AlertBanner variant="error" message={error || 'Match report not found'} />
        <Link to="/history" className="text-xs font-semibold underline">
          Back to Match History
        </Link>
      </div>
    );
  }

  const { match, innings } = data;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Screen-only toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] px-4 py-3">
        <Link
          to={`/match/${publicId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Scorecard
        </Link>

        <Button size="sm" onClick={() => window.print()}>
          <Printer className="h-3.5 w-3.5 text-[#B9E889]" />
          Print / Save as PDF
        </Button>
      </div>

      {/* Printable Report Header */}
      <div className="print-avoid-break rounded-md border border-[#173D30] bg-white p-5 text-[#18251F] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8E3] pb-4">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9 shrink-0" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#738078]">
                InningsDesk Official Match Report
              </p>
              <h1 className="text-xl font-extrabold tracking-[-0.02em] text-[#173D30]">
                {match.name}
              </h1>
            </div>
          </div>

          <div className="text-left text-xs text-[#738078] sm:text-right">
            <p className="font-semibold text-[#18251F]">{match.ground}</p>
            <p>{formatMatchDate(match.matchDate)}</p>
            <p className="tabular-score">
              {match.oversPerInnings} overs per innings • Tennis ball
              {match.rules?.powerplayOvers > 0 ? ` • PP: ${match.rules.powerplayOvers} ov` : ''}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#18251F]">
              {match.teams.teamA.name} vs {match.teams.teamB.name}
            </p>
            {match.toss?.winnerKey && (
              <p className="mt-0.5 text-xs text-[#738078]">
                Toss: {match.teams[match.toss.winnerKey]?.name} won the toss and chose to{' '}
                {match.toss.decision}
              </p>
            )}
          </div>

          {match.result?.summary && (
            <div className="rounded-sm border border-[#16875B]/30 bg-[#16875B]/10 px-3 py-1.5 text-xs font-bold text-[#16875B]">
              {match.result.summary}
            </div>
          )}
        </div>
      </div>

      {/* Render all innings sequentially for printing */}
      {innings.length === 0 ? (
        <div className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
          No innings data recorded for this match.
        </div>
      ) : (
        <div className="space-y-6">
          {innings.map((inn) => (
            <div key={inn.inningsNumber} className="space-y-2">
              <div className="flex items-center justify-between border-b border-[var(--border-strong)] pb-1.5">
                <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#173D30] dark:text-[#B9E889]">
                  Innings {inn.inningsNumber} — {inn.battingTeamName}
                </h2>
                <span className="tabular-score text-xs font-bold">
                  {inn.score.runs}/{inn.score.wickets} ({inn.score.oversDisplay} ov)
                </span>
              </div>
              <ScorecardTables innings={inn} />
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-[var(--border-default)] pt-3 text-[11px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Match ID: {match.publicId}</span>
          <span>Generated by InningsDesk on {new Date().toLocaleDateString('en-IN')}</span>
        </div>
      </div>
    </div>
  );
}
