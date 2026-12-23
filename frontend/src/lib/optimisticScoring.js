function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(legalBalls || 0));
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

function calcRate(runs, legalBalls) {
  return legalBalls > 0 ? round2((runs / legalBalls) * 6) : 0;
}

function buildChip(deliveryType, totalRuns) {
  switch (deliveryType) {
    case 'wide':
      return totalRuns > 1 ? `Wd+${totalRuns - 1}` : 'Wd';
    case 'no_ball':
      return totalRuns > 1 ? `Nb+${totalRuns - 1}` : 'Nb';
    case 'bye':
      return `B${totalRuns}`;
    case 'leg_bye':
      return `Lb${totalRuns}`;
    case 'penalty':
      return `P${totalRuns}`;
    default:
      return String(totalRuns);
  }
}

/**
 * Pure 0ms optimistic state projection for routine scoring taps.
 * Keeps UI responsive while the authoritative backend request completes.
 */
export function applyOptimisticDelivery(scorecard, payload) {
  if (!scorecard?.innings?.length) return scorecard;
  const idx = scorecard.innings.findIndex((i) => i.status === 'in_progress');
  if (idx === -1) return scorecard;

  const match = scorecard.match;
  const inn = scorecard.innings[idx];
  const rules = match?.rules || {};

  const deliveryType = payload.deliveryType || 'normal';
  const inputRuns = Number(payload.runs ?? 0);
  const extraRuns = Number(payload.extraRuns ?? 0);

  let batterRuns = 0;
  let totalRuns = 0;
  let isLegal = true;
  let countsBallFaced = true;
  let bowlerCharged = 0;
  let rotateForRuns = false;
  let nextFreeHit = false;

  if (deliveryType === 'normal') {
    batterRuns = inputRuns;
    totalRuns = inputRuns;
    bowlerCharged = inputRuns;
    rotateForRuns = inputRuns % 2 === 1;
  } else if (deliveryType === 'wide') {
    const base = rules.wideRuns ?? 1;
    const add = extraRuns || inputRuns;
    totalRuns = base + add;
    bowlerCharged = totalRuns;
    isLegal = false;
    countsBallFaced = false;
    rotateForRuns = add % 2 === 1;
    nextFreeHit = Boolean(inn.freeHitActive);
  } else if (deliveryType === 'no_ball') {
    const base = rules.noBallRuns ?? 1;
    const sub = payload.noBallSubType || 'bat';
    if (sub === 'bat') {
      batterRuns = inputRuns;
      bowlerCharged = base + inputRuns;
    } else {
      bowlerCharged = base;
    }
    totalRuns = base + inputRuns;
    isLegal = false;
    countsBallFaced = true;
    rotateForRuns = inputRuns % 2 === 1;
    nextFreeHit = rules.freeHitOnNoBall !== false;
  } else if (deliveryType === 'bye' || deliveryType === 'leg_bye') {
    totalRuns = inputRuns;
    isLegal = true;
    countsBallFaced = true;
    bowlerCharged = 0;
    rotateForRuns = inputRuns % 2 === 1;
  } else if (deliveryType === 'penalty') {
    totalRuns = inputRuns > 0 ? inputRuns : 5;
    isLegal = false;
    countsBallFaced = false;
    bowlerCharged = 0;
    nextFreeHit = Boolean(inn.freeHitActive);
  }

  const nextRuns = inn.score.runs + totalRuns;
  const nextLegalBalls = inn.score.legalBalls + (isLegal ? 1 : 0);
  const maxLegalBalls = (match?.oversPerInnings || 1) * 6;
  const overCompleted = isLegal && nextLegalBalls % 6 === 0;
  const targetReached = inn.target !== null && nextRuns >= inn.target;
  const oversDone = nextLegalBalls >= maxLegalBalls;

  const overNum = Math.floor(inn.score.legalBalls / 6);
  const ballNum = isLegal ? (inn.score.legalBalls % 6) + 1 : inn.score.legalBalls % 6;
  const chip = buildChip(deliveryType, totalRuns);

  let striker = inn.striker
    ? {
        ...inn.striker,
        runs: inn.striker.runs + batterRuns,
        balls: inn.striker.balls + (countsBallFaced ? 1 : 0),
      }
    : null;
  let nonStriker = inn.nonStriker ? { ...inn.nonStriker } : null;

  if (rotateForRuns && nonStriker) {
    [striker, nonStriker] = [nonStriker, striker];
  }
  if (overCompleted && !oversDone && !targetReached && nonStriker) {
    [striker, nonStriker] = [nonStriker, striker];
  }

  const bowler = inn.currentBowler
    ? (() => {
        const bLegal = (inn.currentBowler.legalBalls || 0) + (isLegal ? 1 : 0);
        const bRuns = (inn.currentBowler.runsConceded || 0) + bowlerCharged;
        return {
          ...inn.currentBowler,
          legalBalls: bLegal,
          oversDisplay: formatOvers(bLegal),
          runsConceded: bRuns,
          economy: calcRate(bRuns, bLegal),
        };
      })()
    : null;

  const lastSeq = (inn.recentBalls?.[inn.recentBalls.length - 1]?.sequence || 0) + 1;
  const nextChipItem = {
    sequence: lastSeq,
    oversDisplay: `${overNum}.${ballNum}`,
    chip,
    totalRuns,
    isWicket: false,
    deliveryType,
  };

  const runsRequired =
    inn.target !== null ? Math.max(0, inn.target - nextRuns) : null;
  const ballsRemaining =
    inn.target !== null ? Math.max(0, maxLegalBalls - nextLegalBalls) : null;
  const requiredRunRate =
    inn.target !== null && runsRequired > 0 && ballsRemaining > 0
      ? calcRate(runsRequired, ballsRemaining)
      : inn.target !== null && runsRequired === 0
        ? 0
        : null;

  const powerplayOvers = inn.powerplayOvers ?? 0;
  const isPowerplay =
    powerplayOvers > 0 && !targetReached && !oversDone && nextLegalBalls < powerplayOvers * 6;

  const nextInn = {
    ...inn,
    score: {
      runs: nextRuns,
      wickets: inn.score.wickets,
      legalBalls: nextLegalBalls,
      oversDisplay: formatOvers(nextLegalBalls),
      runRate: calcRate(nextRuns, nextLegalBalls),
    },
    runsRequired,
    ballsRemaining,
    requiredRunRate,
    freeHitActive: nextFreeHit,
    isPowerplay,
    needsNextBowler: overCompleted && !oversDone && !targetReached,
    striker,
    nonStriker,
    currentBowler: bowler,
    recentBalls: [...(inn.recentBalls || []), nextChipItem].slice(-12),
    commentary: [
      ...(inn.commentary || []),
      {
        ...nextChipItem,
        commentary: 'Saving...',
        isPending: true,
      },
    ],
  };

  const nextInnings = scorecard.innings.map((item, i) => (i === idx ? nextInn : item));
  return {
    ...scorecard,
    innings: nextInnings,
  };
}

export function applyOptimisticSwapStrike(scorecard) {
  if (!scorecard?.innings?.length) return scorecard;
  const idx = scorecard.innings.findIndex((i) => i.status === 'in_progress');
  if (idx === -1) return scorecard;
  const inn = scorecard.innings[idx];
  if (!inn.nonStriker) return scorecard;
  const nextInn = {
    ...inn,
    striker: inn.nonStriker,
    nonStriker: inn.striker,
  };
  return {
    ...scorecard,
    innings: scorecard.innings.map((item, i) => (i === idx ? nextInn : item)),
  };
}
