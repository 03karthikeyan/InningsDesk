import { MATCH_STATUS } from '../constants/index.js';
import { Match, MatchState } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { buildFullScorecard } from './scoring.service.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Strips all private administrative/operational fields before returning match data publicly.
 */
export function sanitizePublicMatch(match) {
  const raw = typeof match.toJSON === 'function' ? match.toJSON() : match;
  return {
    publicId: raw.publicId,
    name: raw.name,
    format: raw.format,
    ground: raw.ground,
    matchDate: raw.matchDate,
    oversPerInnings: raw.oversPerInnings,
    playersPerTeam: raw.playersPerTeam,
    teams: {
      teamA: {
        key: 'teamA',
        name: raw.teams?.teamA?.name,
        shortName: raw.teams?.teamA?.shortName,
        players: (raw.teams?.teamA?.players || []).map((p) => ({
          id: p._id?.toString?.() ?? p.id,
          name: p.name,
          isPlayingXI: Boolean(p.isPlayingXI),
          isCaptain: Boolean(p.isCaptain),
          isWicketKeeper: Boolean(p.isWicketKeeper),
        })),
      },
      teamB: {
        key: 'teamB',
        name: raw.teams?.teamB?.name,
        shortName: raw.teams?.teamB?.shortName,
        players: (raw.teams?.teamB?.players || []).map((p) => ({
          id: p._id?.toString?.() ?? p.id,
          name: p.name,
          isPlayingXI: Boolean(p.isPlayingXI),
          isCaptain: Boolean(p.isCaptain),
          isWicketKeeper: Boolean(p.isWicketKeeper),
        })),
      },
    },
    toss: raw.toss ?? { winnerKey: null, decision: null },
    rules: raw.rules ?? {},
    status: raw.status,
    currentInningsNumber: raw.currentInningsNumber ?? 0,
    result: raw.result?.summary ? raw.result : null,
  };
}

function sanitizePublicState(state) {
  if (!state) return null;
  const raw = typeof state.toJSON === 'function' ? state.toJSON() : state;
  return {
    publicId: raw.publicId,
    status: raw.status,
    currentInningsNumber: raw.currentInningsNumber,
    battingTeamKey: raw.battingTeamKey,
    bowlingTeamKey: raw.bowlingTeamKey,
    score: raw.score,
    target: raw.target,
    requiredRunRate: raw.requiredRunRate,
    runsRequired: raw.runsRequired,
    ballsRemaining: raw.ballsRemaining,
    striker: raw.striker,
    nonStriker: raw.nonStriker,
    currentBowler: raw.currentBowler,
    recentBalls: raw.recentBalls || [],
    freeHitActive: Boolean(raw.freeHitActive),
    powerplayOvers: raw.powerplayOvers ?? 0,
    isPowerplay: Boolean(raw.isPowerplay),
    inningsSummaries: raw.inningsSummaries || [],
    result: raw.result?.summary ? raw.result : null,
    eventVersion: raw.eventVersion ?? 0,
    updatedAt: raw.updatedAt,
  };
}

async function attachStates(matches) {
  if (!matches.length) return [];
  const ids = matches.map((m) => m._id);
  const states = await MatchState.find({ matchId: { $in: ids } });
  const stateByPublicId = new Map(states.map((s) => [s.publicId, sanitizePublicState(s)]));

  return matches.map((m) => {
    const clean = sanitizePublicMatch(m);
    return {
      ...clean,
      liveState: stateByPublicId.get(clean.publicId) || null,
    };
  });
}

export async function listPublicMatches({ status, search, limit = 20 } = {}) {
  const filter = {};
  if (status) {
    filter.status = status;
  }
  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { name: safeRegex },
      { ground: safeRegex },
      { 'teams.teamA.name': safeRegex },
      { 'teams.teamB.name': safeRegex },
      { publicId: safeRegex },
    ];
  }

  const docs = await Match.find(filter)
    .sort({ matchDate: -1, createdAt: -1 })
    .limit(limit);

  const enriched = await attachStates(docs);

  return {
    matches: enriched,
    grouped: {
      live: enriched.filter((m) => m.status === MATCH_STATUS.LIVE),
      upcoming: enriched.filter((m) => m.status === MATCH_STATUS.UPCOMING),
      completed: enriched.filter(
        (m) => m.status === MATCH_STATUS.COMPLETED || m.status === MATCH_STATUS.ABANDONED
      ),
    },
  };
}

export async function listLivePublicMatches() {
  const docs = await Match.find({ status: MATCH_STATUS.LIVE })
    .sort({ matchDate: -1, createdAt: -1 })
    .limit(50);
  return attachStates(docs);
}

export async function getPublicMatch(publicId) {
  const match = await Match.findOne({ publicId });
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  const state = await MatchState.findOne({ matchId: match._id });
  return {
    match: sanitizePublicMatch(match),
    state: sanitizePublicState(state),
  };
}

export async function getPublicScorecard(publicId) {
  const match = await Match.findOne({ publicId });
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  const full = await buildFullScorecard(match);
  return {
    match: sanitizePublicMatch(full.match),
    state: sanitizePublicState(full.state),
    innings: full.innings,
  };
}

export async function getPublicCommentary(publicId, { inningsNumber, page = 1, limit = 30 } = {}) {
  const match = await Match.findOne({ publicId });
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  const full = await buildFullScorecard(match);
  const targetInnings = inningsNumber
    ? full.innings.find((i) => i.inningsNumber === inningsNumber)
    : full.innings[full.innings.length - 1];

  if (!targetInnings) {
    return {
      inningsNumber: inningsNumber ?? null,
      commentary: [],
      meta: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const ordered = [...(targetInnings.commentary || [])].reverse();
  const total = ordered.length;
  const start = (page - 1) * limit;
  const paged = ordered.slice(start, start + limit);

  return {
    inningsNumber: targetInnings.inningsNumber,
    battingTeamName: targetInnings.battingTeamName,
    commentary: paged,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
