export function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Converts integer legal balls to cricket overs notation (e.g. 11 -> "1.5").
 */
export function formatOvers(legalBalls = 0) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

export function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) {
    return 0;
  }
  return round2((runs / legalBalls) * 6);
}

export function calculateStrikeRate(runs, ballsFaced) {
  if (!ballsFaced || ballsFaced <= 0) {
    return 0;
  }
  return round2((runs / ballsFaced) * 100);
}

export function calculateEconomy(runsConceded, legalBalls) {
  if (!legalBalls || legalBalls <= 0) {
    return 0;
  }
  return round2((runsConceded / legalBalls) * 6);
}

export function formatBallChip(ball) {
  if (ball.wicket?.isWicket) {
    if (ball.deliveryType === 'wide') {
      return `Wd+W`;
    }
    if (ball.deliveryType === 'no_ball') {
      return `Nb+W`;
    }
    if (ball.batterRuns > 0) {
      return `${ball.batterRuns}+W`;
    }
    return 'W';
  }

  switch (ball.deliveryType) {
    case 'wide':
      return ball.totalRuns > 1 ? `Wd+${ball.totalRuns - 1}` : 'Wd';
    case 'no_ball':
      return ball.totalRuns > 1 ? `Nb+${ball.totalRuns - 1}` : 'Nb';
    case 'bye':
      return `B${ball.extras?.byes ?? ball.totalRuns}`;
    case 'leg_bye':
      return `Lb${ball.extras?.legByes ?? ball.totalRuns}`;
    case 'penalty':
      return `P${ball.extras?.penalty ?? ball.totalRuns}`;
    default:
      return String(ball.batterRuns ?? 0);
  }
}

export function calculateMatchResult({
  teamA,
  teamB,
  innings1,
  innings2,
  maxWicketsTeam2,
}) {
  if (!innings1 || !innings2) {
    return null;
  }

  const firstTeam = innings1.battingTeamKey === 'teamA' ? teamA : teamB;
  const secondTeam = innings2.battingTeamKey === 'teamA' ? teamA : teamB;

  if (innings2.runs > innings1.runs) {
    const wicketsRemaining = Math.max(0, maxWicketsTeam2 - innings2.wickets);
    return {
      winnerKey: innings2.battingTeamKey,
      marginType: 'wickets',
      marginValue: wicketsRemaining,
      summary: `${secondTeam.name} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? '' : 's'}`,
      completedAt: new Date(),
    };
  }

  if (innings1.runs > innings2.runs) {
    const marginRuns = innings1.runs - innings2.runs;
    return {
      winnerKey: innings1.battingTeamKey,
      marginType: 'runs',
      marginValue: marginRuns,
      summary: `${firstTeam.name} won by ${marginRuns} run${marginRuns === 1 ? '' : 's'}`,
      completedAt: new Date(),
    };
  }

  return {
    winnerKey: 'tie',
    marginType: 'tie',
    marginValue: 0,
    summary: 'Match tied',
    completedAt: new Date(),
  };
}
