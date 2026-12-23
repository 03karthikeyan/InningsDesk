export function ScorecardTables({ innings }) {
  if (!innings) {
    return (
      <div className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)] px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
        Innings has not started yet.
      </div>
    );
  }

  const extras = innings.extras || { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalty: 0, total: 0 };

  return (
    <div className="space-y-4">
      {/* Batting Card */}
      <section className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
        <div className="flex items-center justify-between border-b border-[var(--border-default)] px-4 py-2.5">
          <h3 className="text-xs font-bold uppercase tracking-[0.06em]">
            {innings.battingTeamName} Batting
          </h3>
          <span className="tabular-score text-xs font-bold">
            {innings.score.runs}/{innings.score.wickets}{' '}
            <span className="font-medium text-[var(--text-secondary)]">
              ({innings.score.oversDisplay} ov)
            </span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[440px] text-left text-xs">
            <thead className="border-b border-[var(--border-default)] bg-[var(--surface-muted)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2">Batter</th>
                <th className="px-3 py-2 text-right">R</th>
                <th className="px-3 py-2 text-right">B</th>
                <th className="px-3 py-2 text-right">4s</th>
                <th className="px-3 py-2 text-right">6s</th>
                <th className="px-4 py-2 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(innings.battingCard || []).map((batter) => {
                const isAtCrease =
                  !batter.isOut &&
                  (batter.playerId === innings.striker?.playerId ||
                    batter.playerId === innings.nonStriker?.playerId);
                return (
                  <tr key={batter.playerId} className={isAtCrease ? 'bg-[#16875B]/5' : ''}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold">
                        {batter.name}
                        {batter.playerId === innings.striker?.playerId && !batter.isOut ? '*' : ''}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {batter.dismissalText}
                      </p>
                    </td>
                    <td className="tabular-score px-3 py-2.5 text-right font-bold">
                      {batter.runs}
                    </td>
                    <td className="tabular-score px-3 py-2.5 text-right text-[var(--text-secondary)]">
                      {batter.balls}
                    </td>
                    <td className="tabular-score px-3 py-2.5 text-right text-[var(--text-secondary)]">
                      {batter.fours}
                    </td>
                    <td className="tabular-score px-3 py-2.5 text-right text-[var(--text-secondary)]">
                      {batter.sixes}
                    </td>
                    <td className="tabular-score px-4 py-2.5 text-right text-[var(--text-secondary)]">
                      {Number(batter.strikeRate || 0).toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] bg-[var(--surface-canvas)] px-4 py-2.5 text-xs">
          <span className="font-semibold">Extras</span>
          <span className="tabular-score">
            <strong className="mr-1.5">{extras.total}</strong>
            <span className="text-[var(--text-secondary)]">
              (wd {extras.wides}, nb {extras.noBalls}, b {extras.byes}, lb {extras.legByes}
              {extras.penalty > 0 ? `, pen ${extras.penalty}` : ''})
            </span>
          </span>
        </div>
      </section>

      {/* Bowling Card */}
      <section className="overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
        <div className="border-b border-[var(--border-default)] px-4 py-2.5">
          <h3 className="text-xs font-bold uppercase tracking-[0.06em]">
            {innings.bowlingTeamName} Bowling
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[400px] text-left text-xs">
            <thead className="border-b border-[var(--border-default)] bg-[var(--surface-muted)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2">Bowler</th>
                <th className="px-3 py-2 text-right">O</th>
                <th className="px-3 py-2 text-right">M</th>
                <th className="px-3 py-2 text-right">R</th>
                <th className="px-3 py-2 text-right">W</th>
                <th className="px-4 py-2 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(innings.bowlingCard || []).map((bowler) => (
                <tr key={bowler.playerId}>
                  <td className="px-4 py-2.5 font-semibold">{bowler.name}</td>
                  <td className="tabular-score px-3 py-2.5 text-right">{bowler.oversDisplay}</td>
                  <td className="tabular-score px-3 py-2.5 text-right text-[var(--text-secondary)]">
                    {bowler.maidens}
                  </td>
                  <td className="tabular-score px-3 py-2.5 text-right">{bowler.runsConceded}</td>
                  <td className="tabular-score px-3 py-2.5 text-right font-bold">
                    {bowler.wickets}
                  </td>
                  <td className="tabular-score px-4 py-2.5 text-right text-[var(--text-secondary)]">
                    {Number(bowler.economy || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Fall of Wickets & Partnerships */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
          <div className="border-b border-[var(--border-default)] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em]">
            Fall of Wickets
          </div>
          {(innings.fallOfWickets || []).length === 0 ? (
            <p className="px-4 py-5 text-xs text-[var(--text-secondary)]">No wickets yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2 p-4">
              {innings.fallOfWickets.map((fow) => (
                <span
                  key={fow.wicketNumber}
                  className="tabular-score rounded-sm border border-[var(--border-default)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px]"
                >
                  <strong>
                    {fow.wicketNumber}-{fow.score}
                  </strong>{' '}
                  <span className="text-[var(--text-secondary)]">
                    ({fow.playerName}, {fow.oversDisplay})
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel)]">
          <div className="border-b border-[var(--border-default)] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em]">
            Partnerships
          </div>
          {(innings.partnerships || []).length === 0 ? (
            <p className="px-4 py-5 text-xs text-[var(--text-secondary)]">No partnerships yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-default)]">
              {innings.partnerships.map((p, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <span className="truncate font-medium">
                    {(p.batterNames || []).join(' & ')}
                    {p.isCurrent ? '*' : ''}
                  </span>
                  <span className="tabular-score shrink-0 font-bold">
                    {p.runs}{' '}
                    <span className="font-normal text-[var(--text-secondary)]">
                      ({p.balls}b)
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
