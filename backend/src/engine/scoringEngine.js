import {
  BOWLER_CREDITED_DISMISSALS,
  DEFAULT_MATCH_RULES,
  DISMISSAL_TYPES,
} from '../constants/index.js';
import { ApiError } from '../utils/apiError.js';
import { formatDismissalText, generateBallCommentary } from './commentary.js';
import {
  calculateEconomy,
  calculateRunRate,
  calculateStrikeRate,
  formatBallChip,
  formatOvers,
} from './formatters.js';

const FREE_HIT_VALID_DISMISSALS = new Set([
  DISMISSAL_TYPES.RUN_OUT,
  DISMISSAL_TYPES.OBSTRUCTING_FIELD,
  DISMISSAL_TYPES.RETIRED_OUT,
]);

const WIDE_VALID_DISMISSALS = new Set([
  DISMISSAL_TYPES.RUN_OUT,
  DISMISSAL_TYPES.STUMPED,
  DISMISSAL_TYPES.HIT_WICKET,
  DISMISSAL_TYPES.OBSTRUCTING_FIELD,
  DISMISSAL_TYPES.RETIRED_OUT,
]);

export function determineFirstBattingTeam(toss) {
  if (!toss?.winnerKey || !toss?.decision) {
    throw ApiError.badRequest('Toss details are required to start innings', null, 'TOSS_REQUIRED');
  }
  if (toss.decision === 'bat') {
    return toss.winnerKey;
  }
  return toss.winnerKey === 'teamA' ? 'teamB' : 'teamA';
}

export function getOppositeTeamKey(teamKey) {
  return teamKey === 'teamA' ? 'teamB' : 'teamA';
}

export function getMaxWicketsForInnings(playingXICount, rules = DEFAULT_MATCH_RULES) {
  const safeCount = Math.max(2, playingXICount || 2);
  return rules.lastManBatting ? safeCount : safeCount - 1;
}

/**
 * Computes authoritative run breakdowns, legality, strike rotation,
 * free-hit carry-over, and wicket validity for a single delivery.
 */
export function computeDeliveryMetrics(input, rulesInput = {}, isFreeHitActive = false) {
  const rules = { ...DEFAULT_MATCH_RULES, ...(rulesInput || {}) };
  const deliveryType = input.deliveryType || 'normal';
  const inputRuns = Number(input.runs ?? 0);
  const extraRuns = Number(input.extraRuns ?? 0);

  if (!Number.isInteger(inputRuns) || inputRuns < 0 || inputRuns > 12) {
    throw ApiError.badRequest('Runs must be an integer between 0 and 12', null, 'INVALID_RUNS');
  }
  if (!Number.isInteger(extraRuns) || extraRuns < 0 || extraRuns > 12) {
    throw ApiError.badRequest(
      'Extra runs must be an integer between 0 and 12',
      null,
      'INVALID_EXTRA_RUNS'
    );
  }

  let batterRuns = 0;
  let isLegalDelivery = true;
  let countsAsBallFaced = true;
  let runsForRotation = 0;
  let bowlerRunsConceded = 0;
  let nextFreeHitActive = false;

  const extras = {
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penalty: 0,
  };

  switch (deliveryType) {
    case 'normal': {
      batterRuns = inputRuns;
      runsForRotation = inputRuns;
      bowlerRunsConceded = inputRuns;
      isLegalDelivery = true;
      countsAsBallFaced = true;
      nextFreeHitActive = false;
      break;
    }
    case 'wide': {
      const baseWide = rules.wideRuns ?? 1;
      const additional = extraRuns || inputRuns;
      extras.wides = baseWide + additional;
      runsForRotation = additional;
      bowlerRunsConceded = extras.wides;
      isLegalDelivery = false;
      countsAsBallFaced = false;
      nextFreeHitActive = isFreeHitActive;
      break;
    }
    case 'no_ball': {
      const baseNoBall = rules.noBallRuns ?? 1;
      const subType = input.noBallSubType || 'bat';
      extras.noBalls = baseNoBall;
      if (subType === 'bye') {
        extras.byes = inputRuns || extraRuns;
        runsForRotation = extras.byes;
        bowlerRunsConceded = baseNoBall;
      } else if (subType === 'leg_bye') {
        extras.legByes = inputRuns || extraRuns;
        runsForRotation = extras.legByes;
        bowlerRunsConceded = baseNoBall;
      } else {
        batterRuns = inputRuns;
        runsForRotation = batterRuns;
        bowlerRunsConceded = baseNoBall + batterRuns;
      }
      isLegalDelivery = false;
      countsAsBallFaced = true;
      nextFreeHitActive = Boolean(rules.freeHitOnNoBall);
      break;
    }
    case 'bye': {
      extras.byes = inputRuns;
      runsForRotation = inputRuns;
      bowlerRunsConceded = 0;
      isLegalDelivery = true;
      countsAsBallFaced = true;
      nextFreeHitActive = false;
      break;
    }
    case 'leg_bye': {
      extras.legByes = inputRuns;
      runsForRotation = inputRuns;
      bowlerRunsConceded = 0;
      isLegalDelivery = true;
      countsAsBallFaced = true;
      nextFreeHitActive = false;
      break;
    }
    case 'penalty': {
      extras.penalty = inputRuns > 0 ? inputRuns : 5;
      runsForRotation = 0;
      bowlerRunsConceded = 0;
      isLegalDelivery = false;
      countsAsBallFaced = false;
      nextFreeHitActive = isFreeHitActive;
      break;
    }
    default:
      throw ApiError.badRequest(
        `Unsupported delivery type: ${deliveryType}`,
        null,
        'INVALID_DELIVERY_TYPE'
      );
  }

  const totalRuns =
    batterRuns + extras.wides + extras.noBalls + extras.byes + extras.legByes + extras.penalty;

  // Validate wicket against free-hit and wide delivery rules.
  const wicketInput = input.wicket;
  let wicket = {
    isWicket: false,
    dismissalType: null,
    dismissedPlayerId: null,
    fielderId: null,
    creditedToBowler: false,
    description: null,
  };

  if (wicketInput?.isWicket) {
    const dismissalType = wicketInput.dismissalType;
    if (!Object.values(DISMISSAL_TYPES).includes(dismissalType)) {
      throw ApiError.badRequest(
        'Valid dismissal type is required when recording a wicket',
        null,
        'INVALID_DISMISSAL_TYPE'
      );
    }

    if (deliveryType === 'no_ball' && !FREE_HIT_VALID_DISMISSALS.has(dismissalType)) {
      throw ApiError.badRequest(
        `Dismissal '${dismissalType}' is not allowed on a no-ball`,
        null,
        'INVALID_NO_BALL_DISMISSAL'
      );
    }

    if (isFreeHitActive && !FREE_HIT_VALID_DISMISSALS.has(dismissalType)) {
      throw ApiError.badRequest(
        `Dismissal '${dismissalType}' is not allowed on a free hit`,
        null,
        'INVALID_FREE_HIT_DISMISSAL'
      );
    }

    if (deliveryType === 'wide' && !WIDE_VALID_DISMISSALS.has(dismissalType)) {
      throw ApiError.badRequest(
        `Dismissal '${dismissalType}' is not allowed on a wide delivery`,
        null,
        'INVALID_WIDE_DISMISSAL'
      );
    }

    const creditedToBowler =
      deliveryType !== 'no_ball' &&
      !isFreeHitActive &&
      BOWLER_CREDITED_DISMISSALS.has(dismissalType);

    wicket = {
      isWicket: true,
      dismissalType,
      dismissedPlayerId: wicketInput.dismissedPlayerId || input.strikerId || null,
      fielderId: wicketInput.fielderId || null,
      creditedToBowler,
      description: wicketInput.description || null,
    };
  }

  return {
    deliveryType,
    batterRuns,
    extras,
    totalRuns,
    bowlerRunsConceded,
    isLegalDelivery,
    countsAsBallFaced,
    shouldRotateStrikeForRuns: runsForRotation % 2 === 1,
    isFreeHit: isFreeHitActive,
    nextFreeHitActive,
    wicket,
  };
}

/**
 * Pure event-sourced replay engine.
 * Computes the complete authoritative innings scorecard, fall of wickets,
 * partnerships, recent balls, commentary, and end-of-innings condition
 * directly from non-voided BallEvent records.
 */
export function replayInnings({
  match,
  innings,
  ballEvents = [],
  target = null,
}) {
  const rules = { ...DEFAULT_MATCH_RULES, ...(match.rules?.toObject?.() ?? match.rules ?? {}) };
  const battingTeam = match.teams[innings.battingTeamKey];
  const bowlingTeam = match.teams[innings.bowlingTeamKey];

  const playerMap = new Map();
  for (const player of [...(battingTeam.players || []), ...(bowlingTeam.players || [])]) {
    playerMap.set(player._id.toString(), player.name);
  }
  const getName = (id) => (id ? playerMap.get(id.toString()) || 'Unknown' : 'Unknown');

  const maxLegalBalls = match.oversPerInnings * 6;
  const playingXICount = Math.max(
    match.playersPerTeam || 2,
    (battingTeam.players || []).filter((p) => p.isPlayingXI).length
  );
  const maxWickets = getMaxWicketsForInnings(playingXICount, rules);
  const powerplayOvers = Math.max(
    0,
    Math.min(match.oversPerInnings || 0, Math.floor(Number(rules.powerplayOvers) || 0))
  );

  const activeBalls = [...ballEvents]
    .filter((b) => !b.isVoided)
    .sort((a, b) => a.sequence - b.sequence);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const totalsExtras = { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalty: 0 };

  const battingStats = new Map();
  const battingOrder = [];
  const bowlingStats = new Map();
  const bowlingOrder = [];

  const ensureBatter = (id) => {
    const key = id?.toString();
    if (!key) return null;
    if (!battingStats.has(key)) {
      battingStats.set(key, {
        playerId: key,
        name: getName(key),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissalType: null,
        dismissalText: 'not out',
        bowlerId: null,
        fielderId: null,
      });
      battingOrder.push(key);
    }
    return battingStats.get(key);
  };

  const ensureBowler = (id) => {
    const key = id?.toString();
    if (!key) return null;
    if (!bowlingStats.has(key)) {
      bowlingStats.set(key, {
        playerId: key,
        name: getName(key),
        legalBalls: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
      });
      bowlingOrder.push(key);
    }
    return bowlingStats.get(key);
  };

  // Seed opening batters & bowler so live card shows 0(0) immediately on innings start
  if (innings.openingStrikerId) ensureBatter(innings.openingStrikerId);
  if (innings.openingNonStrikerId) ensureBatter(innings.openingNonStrikerId);
  if (innings.openingBowlerId) ensureBowler(innings.openingBowlerId);

  const fallOfWickets = [];
  const partnerships = [];
  let currentPartnership = null;
  let freeHitActive = false;

  // Per-over tracking for maiden calculation
  let overLegalBalls = 0;
  let overBowlerRuns = 0;
  let overBowlerId = null;

  const boundaryThreshold = rules.boundaryRuns ?? 4;
  const sixThreshold = rules.sixRuns ?? 6;
  const commentaryFeed = [];

  const startPartnership = (p1, p2) => {
    if (!p1) return;
    currentPartnership = {
      batterIds: [p1, p2].filter(Boolean),
      batterNames: [p1, p2].filter(Boolean).map(getName),
      runs: 0,
      balls: 0,
      isCurrent: true,
    };
    partnerships.push(currentPartnership);
  };

  if (innings.openingStrikerId) {
    startPartnership(
      innings.openingStrikerId.toString(),
      innings.openingNonStrikerId?.toString() || null
    );
  }

  for (const ball of activeBalls) {
    const strikerId = ball.strikerId?.toString();
    const nonStrikerId = ball.nonStrikerId?.toString();
    const bowlerId = ball.bowlerId?.toString();

    const striker = ensureBatter(strikerId);
    const nonStriker = ensureBatter(nonStrikerId);
    const bowler = ensureBowler(bowlerId);

    if (
      !currentPartnership ||
      !currentPartnership.isCurrent ||
      (strikerId && !currentPartnership.batterIds.includes(strikerId)) ||
      (nonStrikerId &&
        currentPartnership.batterIds.length < 2 &&
        !currentPartnership.batterIds.includes(nonStrikerId))
    ) {
      startPartnership(strikerId, nonStrikerId);
    }

    runs += ball.totalRuns;
    totalsExtras.wides += ball.extras?.wides || 0;
    totalsExtras.noBalls += ball.extras?.noBalls || 0;
    totalsExtras.byes += ball.extras?.byes || 0;
    totalsExtras.legByes += ball.extras?.legByes || 0;
    totalsExtras.penalty += ball.extras?.penalty || 0;

    if (striker) {
      striker.runs += ball.batterRuns || 0;
      if (ball.countsAsBallFaced) {
        striker.balls += 1;
      }
      if (ball.batterRuns === boundaryThreshold) {
        striker.fours += 1;
      } else if (ball.batterRuns === sixThreshold) {
        striker.sixes += 1;
      }
    }

    const bowlerCharged =
      (ball.batterRuns || 0) + (ball.extras?.wides || 0) + (ball.extras?.noBalls || 0);

    if (bowler) {
      bowler.runsConceded += bowlerCharged;
      if (ball.deliveryType === 'wide') bowler.wides += 1;
      if (ball.deliveryType === 'no_ball') bowler.noBalls += 1;
      if (ball.isLegalDelivery) bowler.legalBalls += 1;
    }

    const displayOverNumber = Math.floor(legalBalls / 6);
    const displayBallInOver = ball.isLegalDelivery ? (legalBalls % 6) + 1 : legalBalls % 6;

    if (ball.isLegalDelivery) {
      legalBalls += 1;
      overLegalBalls += 1;
      overBowlerId = bowlerId;
    }
    if (ball.deliveryType !== 'penalty') {
      overBowlerRuns += bowlerCharged;
    }

    if (currentPartnership) {
      currentPartnership.runs += ball.totalRuns;
      if (ball.countsAsBallFaced || ball.isLegalDelivery) {
        currentPartnership.balls += 1;
      }
    }

    let isMaidenOver = false;
    const overCompleted = ball.isLegalDelivery && overLegalBalls === 6;
    if (overCompleted) {
      if (overBowlerRuns === 0 && overBowlerId) {
        const bStats = bowlingStats.get(overBowlerId);
        if (bStats) bStats.maidens += 1;
        isMaidenOver = true;
      }
      overLegalBalls = 0;
      overBowlerRuns = 0;
      overBowlerId = null;
    }

    if (ball.deliveryType === 'wide') {
      // freeHitActive persists
    } else if (ball.deliveryType === 'no_ball') {
      freeHitActive = Boolean(rules.freeHitOnNoBall);
    } else if (ball.deliveryType === 'penalty') {
      // freeHitActive persists
    } else {
      freeHitActive = false;
    }

    let dismissalText = null;
    if (ball.wicket?.isWicket) {
      wickets += 1;
      const dismissedId = ball.wicket.dismissedPlayerId?.toString() || strikerId;
      const dismissedBatter = ensureBatter(dismissedId) || striker || nonStriker;
      dismissalText = formatDismissalText({
        dismissalType: ball.wicket.dismissalType,
        bowlerName: getName(bowlerId),
        fielderName: ball.wicket.fielderId ? getName(ball.wicket.fielderId) : null,
      });

      if (dismissedBatter) {
        dismissedBatter.isOut = true;
        dismissedBatter.dismissalType = ball.wicket.dismissalType;
        dismissedBatter.dismissalText = dismissalText;
        dismissedBatter.bowlerId = ball.wicket.creditedToBowler ? bowlerId : null;
        dismissedBatter.fielderId = ball.wicket.fielderId?.toString() || null;
      }

      if (ball.wicket.creditedToBowler && bowler) {
        bowler.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: wickets,
        score: runs,
        legalBalls,
        oversDisplay: formatOvers(legalBalls),
        playerId: dismissedId,
        playerName: getName(dismissedId),
        dismissalText,
      });

      if (currentPartnership) {
        currentPartnership.isCurrent = false;
        currentPartnership = null;
      }
    }

    const ballCommentary =
      ball.commentaryEdited && ball.commentary
        ? ball.commentary
        : ball.commentary ||
          generateBallCommentary({
            bowlerName: getName(bowlerId),
            strikerName: getName(strikerId),
            dismissedName: ball.wicket?.dismissedPlayerId
              ? getName(ball.wicket.dismissedPlayerId)
              : getName(strikerId),
            fielderName: ball.wicket?.fielderId ? getName(ball.wicket.fielderId) : null,
            deliveryType: ball.deliveryType,
            batterRuns: ball.batterRuns,
            extras: ball.extras,
            totalRuns: ball.totalRuns,
            isFreeHit: ball.isFreeHit,
            wicket: ball.wicket,
            rules,
            overCompleted,
            isMaidenOver,
          });

    commentaryFeed.push({
      id: ball._id?.toString?.() ?? ball.id ?? null,
      sequence: ball.sequence,
      overNumber: displayOverNumber,
      ballInOver: displayBallInOver,
      oversDisplay: `${displayOverNumber}.${displayBallInOver}`,
      chip: formatBallChip(ball),
      totalRuns: ball.totalRuns,
      isWicket: Boolean(ball.wicket?.isWicket),
      deliveryType: ball.deliveryType,
      commentary: ballCommentary,
      commentaryEdited: Boolean(ball.commentaryEdited),
      isMaidenOver,
      timestamp: ball.timestamp,
    });
  }

  const battingCard = battingOrder.map((id) => {
    const b = battingStats.get(id);
    return {
      ...b,
      strikeRate: calculateStrikeRate(b.runs, b.balls),
    };
  });

  const bowlingCard = bowlingOrder.map((id) => {
    const b = bowlingStats.get(id);
    return {
      ...b,
      oversDisplay: formatOvers(b.legalBalls),
      economy: calculateEconomy(b.runsConceded, b.legalBalls),
    };
  });

  const extrasTotal =
    totalsExtras.wides +
    totalsExtras.noBalls +
    totalsExtras.byes +
    totalsExtras.legByes +
    totalsExtras.penalty;

  let endCondition = null;
  if (target !== null && runs >= target) {
    endCondition = 'target_reached';
  } else if (wickets >= maxWickets) {
    endCondition = 'all_out';
  } else if (legalBalls >= maxLegalBalls) {
    endCondition = 'overs_completed';
  }

  const ballsRemaining = target !== null ? Math.max(0, maxLegalBalls - legalBalls) : null;
  const runsRequired = target !== null ? Math.max(0, target - runs) : null;
  const requiredRunRate =
    target !== null && runsRequired > 0 && ballsRemaining > 0
      ? calculateRunRate(runsRequired, ballsRemaining)
      : target !== null && runsRequired === 0
        ? 0
        : null;

  const recentBalls = commentaryFeed.slice(-12).map((item) => ({
    sequence: item.sequence,
    oversDisplay: item.oversDisplay,
    chip: item.chip,
    totalRuns: item.totalRuns,
    isWicket: item.isWicket,
    deliveryType: item.deliveryType,
  }));

  const isPowerplay =
    powerplayOvers > 0 && !endCondition && legalBalls < powerplayOvers * 6;

  return {
    score: {
      runs,
      wickets,
      legalBalls,
      oversDisplay: formatOvers(legalBalls),
      runRate: calculateRunRate(runs, legalBalls),
    },
    extras: {
      ...totalsExtras,
      total: extrasTotal,
    },
    target,
    runsRequired,
    ballsRemaining,
    requiredRunRate,
    maxWickets,
    maxLegalBalls,
    powerplayOvers,
    isPowerplay,
    freeHitActive,
    endCondition,
    battingCard,
    bowlingCard,
    fallOfWickets,
    partnerships,
    recentBalls,
    commentaryFeed,
    lastSequence: activeBalls.length > 0 ? activeBalls[activeBalls.length - 1].sequence : 0,
  };
}
