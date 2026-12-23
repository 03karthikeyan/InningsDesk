import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  DEFAULT_MATCH_RULES,
  INNINGS_STATUS,
  MATCH_STATUS,
} from '../constants/index.js';
import {
  calculateMatchResult,
  computeDeliveryMetrics,
  determineFirstBattingTeam,
  generateBallCommentary,
  getMaxWicketsForInnings,
  getOppositeTeamKey,
  replayInnings,
} from '../engine/index.js';
import {
  BallEvent,
  Innings,
  Match,
  MatchCorrection,
  MatchState,
} from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { assertMatchAccess } from './match.service.js';

function findTeamPlayer(team, playerId) {
  const idStr = playerId?.toString();
  if (!idStr) return null;
  return (team.players || []).find((p) => p._id.toString() === idStr) || null;
}

/**
 * Resolves an existing team player by ID or case-insensitive name.
 * Creates the player on the spot if a typed name is not yet on the team roster
 * (supports gully/local cricket where players arrive late and bat/bowl anytime).
 */
function resolveOrCreatePlayer(team, { playerId, playerName }) {
  if (playerId) {
    const byId = findTeamPlayer(team, playerId);
    if (byId) {
      let modified = false;
      if (!byId.isPlayingXI) {
        byId.isPlayingXI = true;
        modified = true;
      }
      return { player: byId, modified };
    }
  }

  const cleanName = typeof playerName === 'string' ? playerName.trim() : '';
  if (!cleanName) {
    return { player: null, modified: false };
  }

  const byName = (team.players || []).find(
    (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (byName) {
    let modified = false;
    if (!byName.isPlayingXI) {
      byName.isPlayingXI = true;
      modified = true;
    }
    return { player: byName, modified };
  }

  team.players.push({
    name: cleanName,
    isPlayingXI: true,
    isCaptain: false,
    isWicketKeeper: false,
    battingOrder: (team.players || []).length + 1,
  });
  return { player: team.players[team.players.length - 1], modified: true };
}

function makePlayerSummary(team, playerId, statsCard = [], isBowler = false) {
  const idStr = playerId?.toString();
  if (!idStr) return null;
  const player = findTeamPlayer(team, idStr);
  const stats = statsCard.find((s) => s.playerId === idStr);
  if (isBowler) {
    return {
      playerId: idStr,
      name: player?.name || stats?.name || 'Unknown',
      legalBalls: stats?.legalBalls ?? 0,
      oversDisplay: stats?.oversDisplay ?? '0.0',
      maidens: stats?.maidens ?? 0,
      runsConceded: stats?.runsConceded ?? 0,
      wickets: stats?.wickets ?? 0,
      economy: stats?.economy ?? 0,
    };
  }
  return {
    playerId: idStr,
    name: player?.name || stats?.name || 'Unknown',
    runs: stats?.runs ?? 0,
    balls: stats?.balls ?? 0,
    fours: stats?.fours ?? 0,
    sixes: stats?.sixes ?? 0,
    strikeRate: stats?.strikeRate ?? 0,
  };
}

function getTargetForInnings(inningsNumber, inningsList) {
  if (inningsNumber !== 2) return null;
  const first = inningsList.find((i) => i.inningsNumber === 1);
  return first ? first.runs + 1 : null;
}

async function runWithOptionalTransaction(work) {
  let session = null;
  try {
    if (mongoose.connection.readyState === 1) {
      session = await mongoose.startSession();
      session.startTransaction();
      const result = await work(session);
      await session.commitTransaction();
      return result;
    }
  } catch (error) {
    if (session?.inTransaction()) {
      await session.abortTransaction();
    }
    // Standalone MongoDB (non-replica set) does not support transactions;
    // re-throw operational/validation errors, fallback only for unsupported txn errors.
    const txnUnsupported =
      /Transaction numbers are only allowed on a replica set/i.test(error.message) ||
      /does not support transactions/i.test(error.message);
    if (!txnUnsupported) {
      throw error;
    }
  } finally {
    if (session) {
      await session.endSession();
    }
  }
  return work(null);
}

async function loadMatchAndCheckAccess(matchId, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  assertMatchAccess(match, user);
  return match;
}

async function syncMatchStateSnapshot(match, activeInnings, replay, inningsList) {
  const battingTeam = activeInnings ? match.teams[activeInnings.battingTeamKey] : null;
  const bowlingTeam = activeInnings ? match.teams[activeInnings.bowlingTeamKey] : null;

  const inningsSummaries = inningsList
    .sort((a, b) => a.inningsNumber - b.inningsNumber)
    .map((inn) => ({
      inningsNumber: inn.inningsNumber,
      battingTeamKey: inn.battingTeamKey,
      battingTeamName: match.teams[inn.battingTeamKey]?.name || inn.battingTeamKey,
      bowlingTeamKey: inn.bowlingTeamKey,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      oversDisplay: `${Math.floor(inn.legalBalls / 6)}.${inn.legalBalls % 6}`,
      extras: inn.extras,
      target: inn.target ?? null,
      status: inn.status,
      endReason: inn.endReason ?? null,
    }));

  const statePayload = {
    matchId: match._id,
    publicId: match.publicId,
    status: match.status,
    currentInningsNumber: match.currentInningsNumber,
    activeInningsId: activeInnings?._id ?? null,
    battingTeamKey: activeInnings?.battingTeamKey ?? null,
    bowlingTeamKey: activeInnings?.bowlingTeamKey ?? null,
    score: replay?.score ?? {
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      oversDisplay: '0.0',
      runRate: 0,
    },
    target: replay?.target ?? null,
    requiredRunRate: replay?.requiredRunRate ?? null,
    runsRequired: replay?.runsRequired ?? null,
    ballsRemaining: replay?.ballsRemaining ?? null,
    striker:
      battingTeam && activeInnings?.currentStrikerId
        ? makePlayerSummary(battingTeam, activeInnings.currentStrikerId, replay?.battingCard)
        : null,
    nonStriker:
      battingTeam && activeInnings?.currentNonStrikerId
        ? makePlayerSummary(battingTeam, activeInnings.currentNonStrikerId, replay?.battingCard)
        : null,
    currentBowler:
      bowlingTeam && activeInnings?.currentBowlerId
        ? makePlayerSummary(
            bowlingTeam,
            activeInnings.currentBowlerId,
            replay?.bowlingCard,
            true
          )
        : null,
    recentBalls: replay?.recentBalls ?? [],
    freeHitActive: replay?.freeHitActive ?? false,
    powerplayOvers: replay?.powerplayOvers ?? 0,
    isPowerplay: replay?.isPowerplay ?? false,
    needsNextBatter: Boolean(activeInnings?.needsNextBatter),
    needsNextBowler: Boolean(activeInnings?.needsNextBowler),
    inningsSummaries,
    result: match.result?.summary ? match.result : null,
    lastSequence: replay?.lastSequence ?? 0,
  };

  const existing = await MatchState.findOne({ matchId: match._id });
  if (existing) {
    Object.assign(existing, statePayload);
    existing.eventVersion = (existing.eventVersion || 0) + 1;
    await existing.save();
    return existing.toJSON();
  }

  const created = await MatchState.create({
    ...statePayload,
    eventVersion: 1,
  });
  return created.toJSON();
}

function assembleScorecard(match, state, inningsList, allActiveBalls) {
  const inningsDetails = inningsList.map((inn) => {
    const innBalls = allActiveBalls.filter((b) => b.inningsId.toString() === inn._id.toString());
    const target = inn.target ?? getTargetForInnings(inn.inningsNumber, inningsList);
    const replay = replayInnings({ match, innings: inn, ballEvents: innBalls, target });

    const battingTeam = match.teams[inn.battingTeamKey];
    const bowlingTeam = match.teams[inn.bowlingTeamKey];

    return {
      id: inn._id.toString(),
      inningsNumber: inn.inningsNumber,
      battingTeamKey: inn.battingTeamKey,
      battingTeamName: battingTeam.name,
      battingTeamShortName: battingTeam.shortName,
      bowlingTeamKey: inn.bowlingTeamKey,
      bowlingTeamName: bowlingTeam.name,
      bowlingTeamShortName: bowlingTeam.shortName,
      status: inn.status,
      endReason: inn.endReason,
      score: replay.score,
      extras: replay.extras,
      target: replay.target,
      runsRequired: replay.runsRequired,
      ballsRemaining: replay.ballsRemaining,
      requiredRunRate: replay.requiredRunRate,
      powerplayOvers: replay.powerplayOvers,
      isPowerplay: replay.isPowerplay,
      freeHitActive: replay.freeHitActive,
      needsNextBatter: Boolean(inn.needsNextBatter),
      needsNextBowler: Boolean(inn.needsNextBowler),
      striker: inn.currentStrikerId
        ? makePlayerSummary(battingTeam, inn.currentStrikerId, replay.battingCard)
        : null,
      nonStriker: inn.currentNonStrikerId
        ? makePlayerSummary(battingTeam, inn.currentNonStrikerId, replay.battingCard)
        : null,
      currentBowler: inn.currentBowlerId
        ? makePlayerSummary(bowlingTeam, inn.currentBowlerId, replay.bowlingCard, true)
        : null,
      battingCard: replay.battingCard,
      bowlingCard: replay.bowlingCard,
      fallOfWickets: replay.fallOfWickets,
      partnerships: replay.partnerships,
      recentBalls: replay.recentBalls,
      commentary: replay.commentaryFeed,
    };
  });

  return {
    match: match.toJSON(),
    state: state ? (typeof state.toJSON === 'function' ? state.toJSON() : state) : null,
    innings: inningsDetails,
  };
}

export async function buildFullScorecard(match) {
  const [inningsList, allBalls, activeState] = await Promise.all([
    Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 }),
    BallEvent.find({ matchId: match._id, isVoided: false }).sort({ sequence: 1 }),
    MatchState.findOne({ matchId: match._id }),
  ]);

  return assembleScorecard(match, activeState, inningsList, allBalls);
}

export async function startInnings(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);

  if (match.status !== MATCH_STATUS.LIVE) {
    throw ApiError.badRequest(
      'Match must be live before starting an innings',
      null,
      'MATCH_NOT_LIVE'
    );
  }

  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const inProgress = inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS);
  if (inProgress) {
    throw ApiError.badRequest(
      `Innings ${inProgress.inningsNumber} is already in progress`,
      null,
      'INNINGS_ALREADY_ACTIVE'
    );
  }

  const inningsNumber = inningsList.length + 1;
  if (inningsNumber > 2) {
    throw ApiError.badRequest('Both innings have already been played', null, 'MATCH_INNINGS_FULL');
  }

  const firstBattingTeamKey = determineFirstBattingTeam(match.toss);
  const battingTeamKey =
    inningsNumber === 1 ? firstBattingTeamKey : getOppositeTeamKey(firstBattingTeamKey);
  const bowlingTeamKey = getOppositeTeamKey(battingTeamKey);

  const battingTeam = match.teams[battingTeamKey];
  const bowlingTeam = match.teams[bowlingTeamKey];

  const { player: striker } = resolveOrCreatePlayer(battingTeam, {
    playerId: payload.strikerId,
    playerName: payload.strikerName,
  });
  const { player: nonStriker } = resolveOrCreatePlayer(battingTeam, {
    playerId: payload.nonStrikerId,
    playerName: payload.nonStrikerName,
  });
  const { player: bowler } = resolveOrCreatePlayer(bowlingTeam, {
    playerId: payload.bowlerId,
    playerName: payload.bowlerName,
  });

  if (!striker || !nonStriker) {
    throw ApiError.badRequest(
      'Opening striker and non-striker names are required',
      null,
      'INVALID_OPENING_BATTERS'
    );
  }
  if (striker._id.toString() === nonStriker._id.toString()) {
    throw ApiError.badRequest(
      'Striker and non-striker must be different players',
      null,
      'INVALID_OPENING_BATTERS'
    );
  }
  if (!bowler) {
    throw ApiError.badRequest(
      'Opening bowler name is required',
      null,
      'INVALID_OPENING_BOWLER'
    );
  }

  const target = getTargetForInnings(inningsNumber, inningsList);

  const innings = await Innings.create({
    matchId: match._id,
    inningsNumber,
    battingTeamKey,
    bowlingTeamKey,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    target,
    status: INNINGS_STATUS.IN_PROGRESS,
    openingStrikerId: striker._id,
    openingNonStrikerId: nonStriker._id,
    openingBowlerId: bowler._id,
    currentStrikerId: striker._id,
    currentNonStrikerId: nonStriker._id,
    currentBowlerId: bowler._id,
    needsNextBatter: false,
    needsNextBowler: false,
    startedAt: new Date(),
  });

  match.currentInningsNumber = inningsNumber;
  await match.save();

  const updatedList = [...inningsList, innings];
  const replay = replayInnings({ match, innings, ballEvents: [], target });
  const state = await syncMatchStateSnapshot(match, innings, replay, updatedList);

  return {
    innings: innings.toJSON(),
    state,
    scorecard: await buildFullScorecard(match),
  };
}

export async function recordBall(matchId, payload, headerIdempotencyKey, user) {
  return runWithOptionalTransaction(async () => {
    const match = await loadMatchAndCheckAccess(matchId, user);
    if (match.status !== MATCH_STATUS.LIVE) {
      throw ApiError.badRequest('Match is not currently live', null, 'MATCH_NOT_LIVE');
    }

    const idempotencyKey =
      headerIdempotencyKey || payload.idempotencyKey || crypto.randomUUID();

    // Load innings + ball events in parallel (single round trip each, eliminates duplicate queries)
    const [inningsList, allMatchBalls] = await Promise.all([
      Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 }),
      BallEvent.find({ matchId: match._id }).sort({ sequence: 1 }),
    ]);

    // Idempotency guard: duplicate submissions return existing snapshot safely
    const duplicateEvent = allMatchBalls.find((b) => b.idempotencyKey === idempotencyKey);
    if (duplicateEvent) {
      const existingState = await MatchState.findOne({ matchId: match._id });
      return {
        duplicate: true,
        ballEvent: duplicateEvent.toJSON(),
        scorecard: assembleScorecard(
          match,
          existingState,
          inningsList,
          allMatchBalls.filter((b) => !b.isVoided)
        ),
      };
    }

    const innings = inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS);
    if (!innings) {
      throw ApiError.badRequest('No active innings in progress', null, 'NO_ACTIVE_INNINGS');
    }

    if (innings.needsNextBatter) {
      throw ApiError.badRequest(
        'Select the next batter before recording the next delivery',
        null,
        'NEXT_BATTER_REQUIRED'
      );
    }
    if (innings.needsNextBowler) {
      throw ApiError.badRequest(
        'Select the next bowler for the new over before scoring',
        null,
        'NEXT_BOWLER_REQUIRED'
      );
    }

    const inningsIdStr = innings._id.toString();
    const allInningsBalls = allMatchBalls.filter((b) => b.inningsId.toString() === inningsIdStr);
    const existingBalls = allInningsBalls.filter((b) => !b.isVoided);
    const nextSequence =
      allInningsBalls.length > 0
        ? allInningsBalls[allInningsBalls.length - 1].sequence + 1
        : 1;

    const target = innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList);
    const preReplay = replayInnings({
      match,
      innings,
      ballEvents: existingBalls,
      target,
    });

    const strikerId = innings.currentStrikerId;
    const nonStrikerId = innings.currentNonStrikerId;
    const bowlerId = innings.currentBowlerId;

    if (!strikerId || !bowlerId) {
      throw ApiError.badRequest(
        'Active striker and bowler are required to record a delivery',
        null,
        'CREASE_INCOMPLETE'
      );
    }

    const rules = { ...DEFAULT_MATCH_RULES, ...(match.rules?.toObject?.() ?? match.rules ?? {}) };
    const metrics = computeDeliveryMetrics(
      {
        ...payload,
        strikerId: strikerId.toString(),
      },
      rules,
      preReplay.freeHitActive
    );

    const battingTeam = match.teams[innings.battingTeamKey];
    const bowlingTeam = match.teams[innings.bowlingTeamKey];
    let matchModified = false;

    // Resolve typed fielderName (catch/run-out/stumped) before validation & commentary
    if (metrics.wicket.isWicket) {
      const dismissedStr = metrics.wicket.dismissedPlayerId?.toString();
      const validDismissed =
        dismissedStr === strikerId.toString() ||
        (nonStrikerId && dismissedStr === nonStrikerId.toString());
      if (!validDismissed) {
        throw ApiError.badRequest(
          'Dismissed player must be one of the batters currently at the crease',
          null,
          'INVALID_DISMISSED_PLAYER'
        );
      }

      if (payload.wicket?.fielderName?.trim()) {
        const resolvedFielder = resolveOrCreatePlayer(bowlingTeam, {
          playerId: metrics.wicket.fielderId,
          playerName: payload.wicket.fielderName,
        });
        if (resolvedFielder.player) {
          metrics.wicket.fielderId = resolvedFielder.player._id;
          if (resolvedFielder.modified) matchModified = true;
        }
      } else if (
        metrics.wicket.fielderId &&
        !findTeamPlayer(bowlingTeam, metrics.wicket.fielderId)
      ) {
        throw ApiError.badRequest(
          'Fielder must belong to the bowling team',
          null,
          'INVALID_FIELDER'
        );
      }
    }

    // Resolve typed nextBatterName before persisting & replaying
    let resolvedNextBatter = null;
    if (metrics.wicket.isWicket && (payload.nextBatterId || payload.nextBatterName?.trim())) {
      const resolved = resolveOrCreatePlayer(battingTeam, {
        playerId: payload.nextBatterId,
        playerName: payload.nextBatterName,
      });
      resolvedNextBatter = resolved.player;
      if (resolved.modified) matchModified = true;
    }

    if (matchModified) {
      await match.save();
    }

    const legalBallsAfter = preReplay.score.legalBalls + (metrics.isLegalDelivery ? 1 : 0);
    const overNumber = Math.floor(preReplay.score.legalBalls / 6);
    const ballInOver = metrics.isLegalDelivery
      ? (preReplay.score.legalBalls % 6) + 1
      : preReplay.score.legalBalls % 6;

    const overCompleted = metrics.isLegalDelivery && legalBallsAfter % 6 === 0;
    const previousOverBalls = overCompleted
      ? existingBalls.filter((b) => b.overNumber === overNumber)
      : [];
    const bowlerRunsThisOver =
      previousOverBalls.reduce(
        (sum, b) =>
          sum +
          (b.deliveryType === 'penalty'
            ? 0
            : (b.batterRuns || 0) + (b.extras?.wides || 0) + (b.extras?.noBalls || 0)),
        0
      ) + (metrics.deliveryType === 'penalty' ? 0 : metrics.bowlerRunsConceded);
    const isMaidenOver = overCompleted && bowlerRunsThisOver === 0;

    const getName = (team, id) => findTeamPlayer(team, id)?.name || 'Unknown';
    const commentary =
      payload.commentary ||
      generateBallCommentary({
        bowlerName: getName(bowlingTeam, bowlerId),
        strikerName: getName(battingTeam, strikerId),
        dismissedName: metrics.wicket.dismissedPlayerId
          ? getName(battingTeam, metrics.wicket.dismissedPlayerId)
          : getName(battingTeam, strikerId),
        fielderName: metrics.wicket.fielderId
          ? getName(bowlingTeam, metrics.wicket.fielderId)
          : null,
        deliveryType: metrics.deliveryType,
        batterRuns: metrics.batterRuns,
        extras: metrics.extras,
        totalRuns: metrics.totalRuns,
        isFreeHit: metrics.isFreeHit,
        wicket: metrics.wicket,
        rules,
        overCompleted,
        isMaidenOver,
      });

    const ballEvent = await BallEvent.create({
      matchId: match._id,
      inningsId: innings._id,
      inningsNumber: innings.inningsNumber,
      sequence: nextSequence,
      overNumber,
      ballInOver,
      strikerId,
      nonStrikerId: nonStrikerId || strikerId,
      bowlerId,
      deliveryType: metrics.deliveryType,
      batterRuns: metrics.batterRuns,
      extras: metrics.extras,
      totalRuns: metrics.totalRuns,
      isLegalDelivery: metrics.isLegalDelivery,
      countsAsBallFaced: metrics.countsAsBallFaced,
      isFreeHit: metrics.isFreeHit,
      wicket: metrics.wicket,
      commentary,
      commentaryEdited: Boolean(payload.commentary),
      idempotencyKey,
      isVoided: false,
      recordedBy: user.id,
      timestamp: new Date(),
    });

    const postBalls = [...existingBalls, ballEvent];
    const postReplay = replayInnings({
      match,
      innings,
      ballEvents: postBalls,
      target,
    });

    // Update crease rotation
    let nextStrikerId = strikerId;
    let nextNonStrikerId = nonStrikerId;
    let needsNextBatter = false;

    if (metrics.shouldRotateStrikeForRuns && nextNonStrikerId) {
      [nextStrikerId, nextNonStrikerId] = [nextNonStrikerId, nextStrikerId];
    }

    if (metrics.wicket.isWicket) {
      const dismissedStr = metrics.wicket.dismissedPlayerId.toString();
      if (postReplay.endCondition === 'all_out') {
        if (nextStrikerId?.toString() === dismissedStr) nextStrikerId = null;
        if (nextNonStrikerId?.toString() === dismissedStr) nextNonStrikerId = null;
      } else if (resolvedNextBatter) {
        const nextBatterIdStr = resolvedNextBatter._id.toString();
        const alreadyOut = postReplay.battingCard.some(
          (b) => b.playerId === nextBatterIdStr && b.isOut
        );
        const atCrease =
          nextStrikerId?.toString() === nextBatterIdStr ||
          nextNonStrikerId?.toString() === nextBatterIdStr;

        if (alreadyOut || atCrease) {
          throw ApiError.badRequest(
            'Selected next batter is not eligible to bat',
            null,
            'INVALID_NEXT_BATTER'
          );
        }
        if (nextStrikerId?.toString() === dismissedStr) {
          nextStrikerId = resolvedNextBatter._id;
        } else {
          nextNonStrikerId = resolvedNextBatter._id;
        }
      } else if (rules.lastManBatting && postReplay.score.wickets === postReplay.maxWickets - 1) {
        // Last man standing continues alone without a non-striker
        if (nextStrikerId?.toString() === dismissedStr) {
          nextStrikerId = nextNonStrikerId;
        }
        nextNonStrikerId = null;
        needsNextBatter = false;
      } else {
        if (nextStrikerId?.toString() === dismissedStr) {
          nextStrikerId = null;
        } else {
          nextNonStrikerId = null;
        }
        needsNextBatter = true;
      }
    }

    // End of completed over swaps ends (when innings continues)
    let needsNextBowler = false;
    if (overCompleted && !postReplay.endCondition) {
      if (nextNonStrikerId) {
        [nextStrikerId, nextNonStrikerId] = [nextNonStrikerId, nextStrikerId];
      }
      needsNextBowler = true;
    }

    innings.runs = postReplay.score.runs;
    innings.wickets = postReplay.score.wickets;
    innings.legalBalls = postReplay.score.legalBalls;
    innings.extras = {
      wides: postReplay.extras.wides,
      noBalls: postReplay.extras.noBalls,
      byes: postReplay.extras.byes,
      legByes: postReplay.extras.legByes,
      penalty: postReplay.extras.penalty,
    };
    innings.currentStrikerId = nextStrikerId;
    innings.currentNonStrikerId = nextNonStrikerId;
    innings.needsNextBatter = needsNextBatter;
    innings.needsNextBowler = needsNextBowler;

    if (postReplay.endCondition) {
      innings.status = INNINGS_STATUS.COMPLETED;
      innings.endReason = postReplay.endCondition;
      innings.endedAt = new Date();
      innings.needsNextBatter = false;
      innings.needsNextBowler = false;
    }

    await innings.save();

    // Auto-complete match at the end of innings 2
    if (innings.status === INNINGS_STATUS.COMPLETED && innings.inningsNumber === 2) {
      const inn1 = inningsList.find((i) => i.inningsNumber === 1);
      const result = calculateMatchResult({
        teamA: match.teams.teamA,
        teamB: match.teams.teamB,
        innings1: inn1,
        innings2: innings,
        maxWicketsTeam2: postReplay.maxWickets,
      });
      if (result) {
        match.status = MATCH_STATUS.COMPLETED;
        match.result = result;
        match.activeScorerSession = {
          userId: null,
          sessionId: null,
          startedAt: null,
          lastActiveAt: null,
        };
        await match.save();
      }
    }

    const refreshedList = inningsList.map((i) =>
      i._id.toString() === innings._id.toString() ? innings : i
    );
    const state = await syncMatchStateSnapshot(match, innings, postReplay, refreshedList);
    const activeMatchBalls = [
      ...allMatchBalls.filter((b) => !b.isVoided),
      ballEvent,
    ];

    return {
      duplicate: false,
      ballEvent: ballEvent.toJSON(),
      state,
      scorecard: assembleScorecard(match, state, refreshedList, activeMatchBalls),
    };
  });
}

export async function undoLastBall(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const innings =
    inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS) ||
    inningsList[inningsList.length - 1];

  if (!innings) {
    throw ApiError.badRequest('No innings available to undo', null, 'NO_ACTIVE_INNINGS');
  }

  const activeBalls = await BallEvent.find({
    inningsId: innings._id,
    isVoided: false,
  }).sort({ sequence: 1 });

  if (activeBalls.length === 0) {
    throw ApiError.badRequest('No deliveries recorded yet to undo', null, 'NOTHING_TO_UNDO');
  }

  const lastBall = activeBalls[activeBalls.length - 1];
  const previousReplay = replayInnings({
    match,
    innings,
    ballEvents: activeBalls,
    target: innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList),
  });

  lastBall.isVoided = true;
  await lastBall.save();

  const remainingBalls = activeBalls.slice(0, -1);
  const newReplay = replayInnings({
    match,
    innings,
    ballEvents: remainingBalls,
    target: innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList),
  });

  // Restore exact crease state that existed before the undone delivery
  innings.runs = newReplay.score.runs;
  innings.wickets = newReplay.score.wickets;
  innings.legalBalls = newReplay.score.legalBalls;
  innings.extras = {
    wides: newReplay.extras.wides,
    noBalls: newReplay.extras.noBalls,
    byes: newReplay.extras.byes,
    legByes: newReplay.extras.legByes,
    penalty: newReplay.extras.penalty,
  };
  innings.currentStrikerId = lastBall.strikerId;
  innings.currentNonStrikerId = lastBall.nonStrikerId;
  innings.currentBowlerId = lastBall.bowlerId;
  innings.needsNextBatter = false;
  innings.needsNextBowler = false;
  innings.status = INNINGS_STATUS.IN_PROGRESS;
  innings.endReason = null;
  innings.endedAt = null;
  await innings.save();

  if (match.status === MATCH_STATUS.COMPLETED && innings.inningsNumber === 2) {
    match.status = MATCH_STATUS.LIVE;
    match.result = {
      winnerKey: null,
      marginType: null,
      marginValue: null,
      summary: null,
      completedAt: null,
    };
    await match.save();
  }

  await MatchCorrection.create({
    matchId: match._id,
    inningsId: innings._id,
    action: 'undo',
    targetBallEventId: lastBall._id,
    targetSequence: lastBall.sequence,
    reason: payload.reason || 'Undo last delivery',
    performedBy: user.id,
    previousSnapshot: previousReplay.score,
    newSnapshot: newReplay.score,
  });

  const refreshedList = inningsList.map((i) =>
    i._id.toString() === innings._id.toString() ? innings : i
  );
  const state = await syncMatchStateSnapshot(match, innings, newReplay, refreshedList);

  return {
    undoneSequence: lastBall.sequence,
    state,
    scorecard: await buildFullScorecard(match),
  };
}

export async function correctBall(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const innings =
    inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS) ||
    inningsList[inningsList.length - 1];

  if (!innings) {
    throw ApiError.badRequest('No innings available to correct', null, 'NO_ACTIVE_INNINGS');
  }

  const activeBalls = await BallEvent.find({
    inningsId: innings._id,
    isVoided: false,
  }).sort({ sequence: 1 });

  if (activeBalls.length === 0) {
    throw ApiError.badRequest('No deliveries recorded yet to correct', null, 'NOTHING_TO_CORRECT');
  }

  const targetBall = payload.ballEventId
    ? activeBalls.find((b) => b._id.toString() === payload.ballEventId)
    : activeBalls[activeBalls.length - 1];

  if (!targetBall) {
    throw ApiError.notFound('Target delivery not found', 'BALL_EVENT_NOT_FOUND');
  }

  const target = innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList);
  const previousReplay = replayInnings({ match, innings, ballEvents: activeBalls, target });

  const rules = { ...DEFAULT_MATCH_RULES, ...(match.rules?.toObject?.() ?? match.rules ?? {}) };
  const metrics = computeDeliveryMetrics(
    {
      ...payload,
      strikerId: targetBall.strikerId.toString(),
    },
    rules,
    targetBall.isFreeHit
  );

  const battingTeam = match.teams[innings.battingTeamKey];
  const bowlingTeam = match.teams[innings.bowlingTeamKey];
  if (metrics.wicket.isWicket && payload.wicket?.fielderName?.trim()) {
    const resolvedFielder = resolveOrCreatePlayer(bowlingTeam, {
      playerId: metrics.wicket.fielderId,
      playerName: payload.wicket.fielderName,
    });
    if (resolvedFielder.player) {
      metrics.wicket.fielderId = resolvedFielder.player._id;
      if (resolvedFielder.modified) {
        await match.save();
      }
    }
  }
  const getName = (team, id) => findTeamPlayer(team, id)?.name || 'Unknown';

  targetBall.deliveryType = metrics.deliveryType;
  targetBall.batterRuns = metrics.batterRuns;
  targetBall.extras = metrics.extras;
  targetBall.totalRuns = metrics.totalRuns;
  targetBall.isLegalDelivery = metrics.isLegalDelivery;
  targetBall.countsAsBallFaced = metrics.countsAsBallFaced;
  targetBall.wicket = metrics.wicket;
  targetBall.commentary =
    payload.commentary ||
    generateBallCommentary({
      bowlerName: getName(bowlingTeam, targetBall.bowlerId),
      strikerName: getName(battingTeam, targetBall.strikerId),
      dismissedName: metrics.wicket.dismissedPlayerId
        ? getName(battingTeam, metrics.wicket.dismissedPlayerId)
        : getName(battingTeam, targetBall.strikerId),
      fielderName: metrics.wicket.fielderId
        ? getName(bowlingTeam, metrics.wicket.fielderId)
        : null,
      deliveryType: metrics.deliveryType,
      batterRuns: metrics.batterRuns,
      extras: metrics.extras,
      totalRuns: metrics.totalRuns,
      isFreeHit: metrics.isFreeHit,
      wicket: metrics.wicket,
      rules,
    });
  targetBall.commentaryEdited = Boolean(payload.commentary);
  await targetBall.save();

  const newReplay = replayInnings({ match, innings, ballEvents: activeBalls, target });

  innings.runs = newReplay.score.runs;
  innings.wickets = newReplay.score.wickets;
  innings.legalBalls = newReplay.score.legalBalls;
  innings.extras = {
    wides: newReplay.extras.wides,
    noBalls: newReplay.extras.noBalls,
    byes: newReplay.extras.byes,
    legByes: newReplay.extras.legByes,
    penalty: newReplay.extras.penalty,
  };
  await innings.save();

  await MatchCorrection.create({
    matchId: match._id,
    inningsId: innings._id,
    action: 'correct',
    targetBallEventId: targetBall._id,
    targetSequence: targetBall.sequence,
    reason: payload.reason,
    performedBy: user.id,
    previousSnapshot: previousReplay.score,
    newSnapshot: newReplay.score,
  });

  const refreshedList = inningsList.map((i) =>
    i._id.toString() === innings._id.toString() ? innings : i
  );
  const state = await syncMatchStateSnapshot(match, innings, newReplay, refreshedList);

  return {
    correctedBall: targetBall.toJSON(),
    state,
    scorecard: await buildFullScorecard(match),
  };
}

export async function changeBowler(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const innings = inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS);
  if (!innings) {
    throw ApiError.badRequest('No active innings in progress', null, 'NO_ACTIVE_INNINGS');
  }

  const bowlingTeam = match.teams[innings.bowlingTeamKey];
  const { player: bowler, modified } = resolveOrCreatePlayer(bowlingTeam, {
    playerId: payload.bowlerId,
    playerName: payload.bowlerName,
  });
  if (!bowler) {
    throw ApiError.badRequest(
      'Bowler name or selection is required',
      null,
      'INVALID_BOWLER'
    );
  }
  const bowlerIdStr = bowler._id.toString();

  if (
    innings.needsNextBowler &&
    innings.currentBowlerId?.toString() === bowlerIdStr
  ) {
    throw ApiError.badRequest(
      'The same bowler cannot bowl two consecutive overs',
      null,
      'CONSECUTIVE_OVER_NOT_ALLOWED'
    );
  }

  if (modified) {
    await match.save();
  }

  innings.currentBowlerId = bowler._id;
  innings.needsNextBowler = false;
  await innings.save();

  const balls = await BallEvent.find({ inningsId: innings._id, isVoided: false }).sort({
    sequence: 1,
  });
  const target = innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList);
  const replay = replayInnings({ match, innings, ballEvents: balls, target });
  const state = await syncMatchStateSnapshot(match, innings, replay, inningsList);

  return { state };
}

export async function changeStriker(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const innings = inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS);
  if (!innings) {
    throw ApiError.badRequest('No active innings in progress', null, 'NO_ACTIVE_INNINGS');
  }

  if (payload?.strikerId) {
    const battingTeam = match.teams[innings.battingTeamKey];
    const nextStriker = findTeamPlayer(battingTeam, payload.strikerId);
    if (!nextStriker || !nextStriker.isPlayingXI) {
      throw ApiError.badRequest('Invalid striker selected', null, 'INVALID_BATTER');
    }
    innings.currentStrikerId = nextStriker._id;
    if (payload.nonStrikerId) {
      const nextNonStriker = findTeamPlayer(battingTeam, payload.nonStrikerId);
      if (!nextNonStriker || !nextNonStriker.isPlayingXI) {
        throw ApiError.badRequest('Invalid non-striker selected', null, 'INVALID_BATTER');
      }
      innings.currentNonStrikerId = nextNonStriker._id;
    }
  } else {
    if (!innings.currentNonStrikerId) {
      throw ApiError.badRequest(
        'Cannot swap strike when only one batter is at the crease',
        null,
        'SINGLE_BATTER_AT_CREASE'
      );
    }
    const prevStriker = innings.currentStrikerId;
    innings.currentStrikerId = innings.currentNonStrikerId;
    innings.currentNonStrikerId = prevStriker;
  }

  await innings.save();

  const balls = await BallEvent.find({ inningsId: innings._id, isVoided: false }).sort({
    sequence: 1,
  });
  const target = innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList);
  const replay = replayInnings({ match, innings, ballEvents: balls, target });
  const state = await syncMatchStateSnapshot(match, innings, replay, inningsList);

  return { state };
}

export async function selectNextBatter(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const innings = inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS);
  if (!innings) {
    throw ApiError.badRequest('No active innings in progress', null, 'NO_ACTIVE_INNINGS');
  }

  const battingTeam = match.teams[innings.battingTeamKey];
  const { player: batter, modified } = resolveOrCreatePlayer(battingTeam, {
    playerId: payload.batterId,
    playerName: payload.batterName,
  });
  if (!batter) {
    throw ApiError.badRequest(
      'Batter name or selection is required',
      null,
      'INVALID_BATTER'
    );
  }
  const batterIdStr = batter._id.toString();

  const balls = await BallEvent.find({ inningsId: innings._id, isVoided: false }).sort({
    sequence: 1,
  });
  const target = innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList);
  const replay = replayInnings({ match, innings, ballEvents: balls, target });

  const alreadyOut = replay.battingCard.some(
    (b) => b.playerId === batterIdStr && b.isOut
  );
  if (alreadyOut) {
    throw ApiError.badRequest('This batter has already been dismissed', null, 'BATTER_OUT');
  }

  const atCrease =
    innings.currentStrikerId?.toString() === batterIdStr ||
    innings.currentNonStrikerId?.toString() === batterIdStr;
  if (atCrease) {
    throw ApiError.badRequest('This batter is already at the crease', null, 'BATTER_AT_CREASE');
  }

  if (modified) {
    await match.save();
  }

  if (payload.position === 'striker' || !innings.currentStrikerId) {
    innings.currentStrikerId = batter._id;
  } else {
    innings.currentNonStrikerId = batter._id;
  }
  innings.needsNextBatter = false;
  await innings.save();

  const state = await syncMatchStateSnapshot(match, innings, replay, inningsList);
  return { state };
}

export async function endInnings(matchId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const inningsList = await Innings.find({ matchId: match._id }).sort({ inningsNumber: 1 });
  const innings = inningsList.find((i) => i.status === INNINGS_STATUS.IN_PROGRESS);
  if (!innings) {
    throw ApiError.badRequest('No active innings in progress', null, 'NO_ACTIVE_INNINGS');
  }

  innings.status = INNINGS_STATUS.COMPLETED;
  innings.endReason = payload.reason || 'manual';
  innings.endedAt = new Date();
  innings.needsNextBatter = false;
  innings.needsNextBowler = false;
  await innings.save();

  const balls = await BallEvent.find({ inningsId: innings._id, isVoided: false }).sort({
    sequence: 1,
  });
  const target = innings.target ?? getTargetForInnings(innings.inningsNumber, inningsList);
  const replay = replayInnings({ match, innings, ballEvents: balls, target });

  if (innings.inningsNumber === 2) {
    const inn1 = inningsList.find((i) => i.inningsNumber === 1);
    const rules = { ...DEFAULT_MATCH_RULES, ...(match.rules?.toObject?.() ?? match.rules ?? {}) };
    const xiCount =
      (match.teams[innings.battingTeamKey].players || []).filter((p) => p.isPlayingXI).length ||
      match.playersPerTeam;
    const result = calculateMatchResult({
      teamA: match.teams.teamA,
      teamB: match.teams.teamB,
      innings1: inn1,
      innings2: innings,
      maxWicketsTeam2: getMaxWicketsForInnings(xiCount, rules),
    });
    if (result) {
      match.status = MATCH_STATUS.COMPLETED;
      match.result = result;
      await match.save();
    }
  }

  const refreshedList = inningsList.map((i) =>
    i._id.toString() === innings._id.toString() ? innings : i
  );
  const state = await syncMatchStateSnapshot(match, innings, replay, refreshedList);

  return {
    innings: innings.toJSON(),
    state,
    scorecard: await buildFullScorecard(match),
  };
}

export async function editBallCommentary(matchId, ballId, payload, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const ball = await BallEvent.findOne({ _id: ballId, matchId: match._id });
  if (!ball) {
    throw ApiError.notFound('Ball event not found', 'BALL_EVENT_NOT_FOUND');
  }

  const previousCommentary = ball.commentary;
  ball.commentary = payload.commentary;
  ball.commentaryEdited = true;
  await ball.save();

  await MatchCorrection.create({
    matchId: match._id,
    inningsId: ball.inningsId,
    action: 'commentary_edit',
    targetBallEventId: ball._id,
    targetSequence: ball.sequence,
    reason: payload.reason || 'Manual commentary edit',
    performedBy: user.id,
    previousSnapshot: { commentary: previousCommentary },
    newSnapshot: { commentary: payload.commentary },
  });

  return {
    ballEvent: ball.toJSON(),
    publicId: match.publicId,
  };
}

const SCORER_SESSION_TTL_MS = 10 * 60 * 1000;

export async function claimScorerSession(matchId, { sessionId, force = false } = {}, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const existing = match.activeScorerSession;
  const isFresh =
    existing?.sessionId &&
    existing?.lastActiveAt &&
    Date.now() - new Date(existing.lastActiveAt).getTime() < SCORER_SESSION_TTL_MS;

  const heldByAnother =
    isFresh &&
    (existing.userId?.toString() !== user.id ||
      (sessionId && existing.sessionId !== sessionId));

  if (heldByAnother && !(force && user.role === 'admin')) {
    throw ApiError.conflict(
      'Another scorer session is currently active for this match',
      { activeSince: existing.startedAt },
      'SCORER_SESSION_LOCKED'
    );
  }

  const activeSessionId = sessionId || crypto.randomUUID();
  const now = new Date();
  match.activeScorerSession = {
    userId: user.id,
    sessionId: activeSessionId,
    startedAt: existing?.sessionId === activeSessionId ? existing.startedAt : now,
    lastActiveAt: now,
  };
  await match.save();

  return {
    sessionId: activeSessionId,
    userId: user.id,
    lastActiveAt: now,
  };
}

export async function releaseScorerSession(matchId, { sessionId } = {}, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  const existing = match.activeScorerSession;

  if (
    existing?.sessionId &&
    (user.role === 'admin' ||
      existing.userId?.toString() === user.id ||
      (sessionId && existing.sessionId === sessionId))
  ) {
    match.activeScorerSession = {
      userId: null,
      sessionId: null,
      startedAt: null,
      lastActiveAt: null,
    };
    await match.save();
  }

  return { released: true };
}

export async function getScorecard(matchId, user) {
  const match = await loadMatchAndCheckAccess(matchId, user);
  return buildFullScorecard(match);
}
