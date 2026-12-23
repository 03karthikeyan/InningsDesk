export const USER_ROLES = Object.freeze({
  ADMIN: 'admin',
  SCORER: 'scorer',
});

export const MATCH_STATUS = Object.freeze({
  UPCOMING: 'upcoming',
  LIVE: 'live',
  COMPLETED: 'completed',
  ABANDONED: 'abandoned',
});

export const INNINGS_STATUS = Object.freeze({
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
});

export const MATCH_FORMAT = Object.freeze({
  TENNIS_BALL: 'tennis_ball',
});

export const OVERS_PRESETS = Object.freeze([5, 6, 8, 10, 12, 15, 20]);

export const EXTRA_TYPES = Object.freeze({
  WIDE: 'wide',
  NO_BALL: 'no_ball',
  BYE: 'bye',
  LEG_BYE: 'leg_bye',
  PENALTY: 'penalty',
});

export const DISMISSAL_TYPES = Object.freeze({
  BOWLED: 'bowled',
  CAUGHT: 'caught',
  LBW: 'lbw',
  RUN_OUT: 'run_out',
  STUMPED: 'stumped',
  HIT_WICKET: 'hit_wicket',
  RETIRED_OUT: 'retired_out',
  OBSTRUCTING_FIELD: 'obstructing_field',
});

export const BOWLER_CREDITED_DISMISSALS = Object.freeze(
  new Set([
    DISMISSAL_TYPES.BOWLED,
    DISMISSAL_TYPES.CAUGHT,
    DISMISSAL_TYPES.LBW,
    DISMISSAL_TYPES.STUMPED,
    DISMISSAL_TYPES.HIT_WICKET,
  ])
);

export const DEFAULT_MATCH_RULES = Object.freeze({
  oneTipCatch: false,
  freeHitOnNoBall: true,
  lastManBatting: false,
  powerplayOvers: 0,
  wideRuns: 1,
  noBallRuns: 1,
  boundaryRuns: 4,
  sixRuns: 6,
});
