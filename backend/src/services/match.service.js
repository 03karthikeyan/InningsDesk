import {
  DEFAULT_MATCH_RULES,
  MATCH_STATUS,
  USER_ROLES,
} from '../constants/index.js';
import { Match, MatchState, User } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function deriveShortName(name) {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 4);
  }
  return words[0]?.slice(0, 3).toUpperCase() || 'TM';
}

export function assertMatchAccess(match, user) {
  if (user.role === USER_ROLES.ADMIN) {
    return;
  }
  const assignedId = match.assignedScorer?._id?.toString?.() ?? match.assignedScorer?.toString?.();
  if (!assignedId || assignedId !== user.id) {
    throw ApiError.forbidden('You are not assigned to this match', 'MATCH_ACCESS_DENIED');
  }
}

async function validateAssignedScorer(scorerId) {
  if (!scorerId) {
    return null;
  }
  const scorer = await User.findById(scorerId);
  if (!scorer || !scorer.isActive) {
    throw ApiError.badRequest(
      'Assigned scorer account does not exist or is inactive',
      null,
      'INVALID_SCORER'
    );
  }
  return scorer._id;
}

function buildTeamDocument(key, input) {
  return {
    key,
    name: input.name,
    shortName: input.shortName || deriveShortName(input.name),
    players: (input.players || []).map((player, index) => ({
      name: player.name,
      isPlayingXI: player.isPlayingXI ?? true,
      isCaptain: player.isCaptain ?? false,
      isWicketKeeper: player.isWicketKeeper ?? false,
      battingOrder: player.battingOrder ?? index + 1,
    })),
  };
}

function formatTeamRoster(team) {
  const players = team.players || [];
  return {
    key: team.key,
    name: team.name,
    shortName: team.shortName,
    playingXICount: players.filter((p) => p.isPlayingXI).length,
    players,
  };
}

export async function createMatch(payload, actor) {
  const assignedScorerId = await validateAssignedScorer(payload.assignedScorer);

  const match = await Match.create({
    name: payload.name,
    ground: payload.ground,
    matchDate: payload.matchDate,
    format: payload.format,
    oversPerInnings: payload.oversPerInnings,
    playersPerTeam: payload.playersPerTeam,
    teams: {
      teamA: buildTeamDocument('teamA', payload.teamA),
      teamB: buildTeamDocument('teamB', payload.teamB),
    },
    toss: payload.toss ?? { winnerKey: null, decision: null },
    rules: {
      ...DEFAULT_MATCH_RULES,
      ...(payload.rules || {}),
    },
    status: MATCH_STATUS.UPCOMING,
    assignedScorer: assignedScorerId,
    createdBy: actor.id,
  });

  await MatchState.create({
    matchId: match._id,
    publicId: match.publicId,
    status: match.status,
    currentInningsNumber: 0,
    score: {
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      oversDisplay: '0.0',
      runRate: 0,
    },
  });

  return match.toJSON();
}

export async function listMatches(query, user) {
  const filter = {};

  if (user.role !== USER_ROLES.ADMIN) {
    filter.assignedScorer = user.id;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    const safeRegex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { name: safeRegex },
      { ground: safeRegex },
      { 'teams.teamA.name': safeRegex },
      { 'teams.teamB.name': safeRegex },
      { publicId: safeRegex },
    ];
  }

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [matches, total] = await Promise.all([
    Match.find(filter)
      .sort({ matchDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Match.countDocuments(filter),
  ]);

  return {
    matches: matches.map((m) => m.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getMatchById(matchId, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }

  assertMatchAccess(match, user);

  const state = await MatchState.findOne({ matchId: match._id });
  return {
    match: match.toJSON(),
    state: state ? state.toJSON() : null,
  };
}

export async function updateMatch(matchId, payload) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }

  const isScorerOnlyUpdate =
    Object.keys(payload).length === 1 && Object.hasOwn(payload, 'assignedScorer');

  if (match.status !== MATCH_STATUS.UPCOMING) {
    if (!(match.status === MATCH_STATUS.LIVE && isScorerOnlyUpdate)) {
      throw ApiError.badRequest(
        'Match details can only be edited before the match starts (only scorer reassignment is allowed while live)',
        null,
        'MATCH_LOCKED'
      );
    }
  }

  if (Object.hasOwn(payload, 'assignedScorer')) {
    match.assignedScorer = await validateAssignedScorer(payload.assignedScorer);
  }

  if (payload.name !== undefined) match.name = payload.name;
  if (payload.ground !== undefined) match.ground = payload.ground;
  if (payload.matchDate !== undefined) match.matchDate = payload.matchDate;
  if (payload.oversPerInnings !== undefined) match.oversPerInnings = payload.oversPerInnings;

  if (payload.playersPerTeam !== undefined) {
    const teamAXi = match.teams.teamA.players.filter((p) => p.isPlayingXI).length;
    const teamBXi = match.teams.teamB.players.filter((p) => p.isPlayingXI).length;
    if (payload.playersPerTeam < Math.max(teamAXi, teamBXi)) {
      throw ApiError.badRequest(
        'playersPerTeam cannot be less than the currently selected Playing XI count',
        null,
        'INVALID_PLAYERS_COUNT'
      );
    }
    match.playersPerTeam = payload.playersPerTeam;
  }

  if (payload.teamA) {
    if (payload.teamA.name !== undefined) {
      match.teams.teamA.name = payload.teamA.name;
      if (payload.teamA.shortName === undefined) {
        match.teams.teamA.shortName = deriveShortName(payload.teamA.name);
      }
    }
    if (payload.teamA.shortName !== undefined) {
      match.teams.teamA.shortName = payload.teamA.shortName;
    }
  }

  if (payload.teamB) {
    if (payload.teamB.name !== undefined) {
      match.teams.teamB.name = payload.teamB.name;
      if (payload.teamB.shortName === undefined) {
        match.teams.teamB.shortName = deriveShortName(payload.teamB.name);
      }
    }
    if (payload.teamB.shortName !== undefined) {
      match.teams.teamB.shortName = payload.teamB.shortName;
    }
  }

  if (match.teams.teamA.name.toLowerCase() === match.teams.teamB.name.toLowerCase()) {
    throw ApiError.badRequest(
      'Team A and Team B must have different names',
      null,
      'DUPLICATE_TEAM_NAMES'
    );
  }

  if (payload.toss !== undefined) {
    match.toss = payload.toss ?? { winnerKey: null, decision: null };
  }

  if (payload.rules) {
    match.rules = {
      ...DEFAULT_MATCH_RULES,
      ...(match.rules?.toObject?.() ?? match.rules),
      ...payload.rules,
    };
  }

  await match.save();
  return match.toJSON();
}

export async function startMatch(matchId, payload, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  assertMatchAccess(match, user);

  if (match.status !== MATCH_STATUS.UPCOMING) {
    throw ApiError.badRequest(
      `Cannot start a match with status '${match.status}'`,
      null,
      'INVALID_MATCH_TRANSITION'
    );
  }

  if (payload?.toss) {
    match.toss = payload.toss;
  }

  if (!match.toss?.winnerKey || !match.toss?.decision) {
    throw ApiError.badRequest(
      'Toss winner and decision must be recorded before starting the match',
      null,
      'TOSS_REQUIRED'
    );
  }

  // Gully/local cricket mode: players can be typed directly when starting an innings
  // or joining mid-match, so pre-filling squads before starting is optional.
  match.status = MATCH_STATUS.LIVE;
  await match.save();

  await MatchState.findOneAndUpdate(
    { matchId: match._id },
    { status: MATCH_STATUS.LIVE },
    { new: true }
  );

  return match.toJSON();
}

export async function endMatch(matchId, payload, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  assertMatchAccess(match, user);

  if (
    match.status === MATCH_STATUS.COMPLETED ||
    match.status === MATCH_STATUS.ABANDONED
  ) {
    throw ApiError.badRequest('Match has already ended', null, 'MATCH_ALREADY_ENDED');
  }

  const isAbandoned = Boolean(payload?.abandoned);
  match.status = isAbandoned ? MATCH_STATUS.ABANDONED : MATCH_STATUS.COMPLETED;
  match.activeScorerSession = {
    userId: null,
    sessionId: null,
    startedAt: null,
    lastActiveAt: null,
  };
  match.result = {
    winnerKey: isAbandoned ? 'no_result' : (payload?.winnerKey ?? null),
    marginType: isAbandoned ? 'abandoned' : (payload?.marginType ?? null),
    marginValue: isAbandoned ? null : (payload?.marginValue ?? null),
    summary:
      payload?.summary ||
      (isAbandoned ? 'Match abandoned' : 'Match ended'),
    completedAt: new Date(),
  };

  await match.save();

  await MatchState.findOneAndUpdate(
    { matchId: match._id },
    {
      status: match.status,
      result: match.result,
    },
    { new: true }
  );

  return match.toJSON();
}

export async function getMatchPlayers(matchId, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  assertMatchAccess(match, user);

  return {
    matchId: match._id.toString(),
    playersPerTeam: match.playersPerTeam,
    teamA: formatTeamRoster(match.teams.teamA),
    teamB: formatTeamRoster(match.teams.teamB),
  };
}

export async function addPlayer(matchId, payload, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  assertMatchAccess(match, user);

  if (
    match.status === MATCH_STATUS.COMPLETED ||
    match.status === MATCH_STATUS.ABANDONED
  ) {
    throw ApiError.badRequest(
      'Cannot modify players in a completed or abandoned match',
      null,
      'MATCH_LOCKED'
    );
  }

  const team = match.teams[payload.teamKey];
  const currentXiCount = team.players.filter((p) => p.isPlayingXI).length;

  if (payload.isPlayingXI && currentXiCount >= match.playersPerTeam) {
    throw ApiError.badRequest(
      `${team.name} already has the maximum Playing XI (${match.playersPerTeam})`,
      null,
      'PLAYING_XI_FULL'
    );
  }

  // Maintain single captain & single wicketkeeper invariants per team.
  if (payload.isCaptain) {
    for (const existing of team.players) {
      existing.isCaptain = false;
    }
  }
  if (payload.isWicketKeeper) {
    for (const existing of team.players) {
      existing.isWicketKeeper = false;
    }
  }

  team.players.push({
    name: payload.name,
    isPlayingXI: payload.isPlayingXI,
    isCaptain: payload.isCaptain,
    isWicketKeeper: payload.isWicketKeeper,
    battingOrder: payload.battingOrder ?? team.players.length + 1,
  });

  await match.save();
  const createdPlayer = team.players[team.players.length - 1];

  return {
    teamKey: payload.teamKey,
    player: createdPlayer,
    team: formatTeamRoster(team),
  };
}

export async function updatePlayer(matchId, playerId, payload, user) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw ApiError.notFound('Match not found', 'MATCH_NOT_FOUND');
  }
  assertMatchAccess(match, user);

  if (
    match.status === MATCH_STATUS.COMPLETED ||
    match.status === MATCH_STATUS.ABANDONED
  ) {
    throw ApiError.badRequest(
      'Cannot modify players in a completed or abandoned match',
      null,
      'MATCH_LOCKED'
    );
  }

  let targetTeamKey = null;
  let targetPlayer = null;

  for (const key of ['teamA', 'teamB']) {
    const found = match.teams[key].players.id(playerId);
    if (found) {
      targetTeamKey = key;
      targetPlayer = found;
      break;
    }
  }

  if (!targetPlayer) {
    throw ApiError.notFound('Player not found in this match', 'PLAYER_NOT_FOUND');
  }

  const team = match.teams[targetTeamKey];

  if (payload.isPlayingXI === true && !targetPlayer.isPlayingXI) {
    const xiCount = team.players.filter((p) => p.isPlayingXI).length;
    if (xiCount >= match.playersPerTeam) {
      throw ApiError.badRequest(
        `${team.name} already has the maximum Playing XI (${match.playersPerTeam})`,
        null,
        'PLAYING_XI_FULL'
      );
    }
  }

  if (payload.isCaptain === true) {
    for (const p of team.players) {
      p.isCaptain = p._id.toString() === targetPlayer._id.toString();
    }
  } else if (payload.isCaptain === false) {
    targetPlayer.isCaptain = false;
  }

  if (payload.isWicketKeeper === true) {
    for (const p of team.players) {
      p.isWicketKeeper = p._id.toString() === targetPlayer._id.toString();
    }
  } else if (payload.isWicketKeeper === false) {
    targetPlayer.isWicketKeeper = false;
  }

  if (payload.name !== undefined) targetPlayer.name = payload.name;
  if (payload.isPlayingXI !== undefined) targetPlayer.isPlayingXI = payload.isPlayingXI;
  if (payload.battingOrder !== undefined) targetPlayer.battingOrder = payload.battingOrder;

  await match.save();

  return {
    teamKey: targetTeamKey,
    player: targetPlayer,
    team: formatTeamRoster(team),
  };
}
