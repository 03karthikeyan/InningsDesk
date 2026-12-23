import { DISMISSAL_TYPES } from '../constants/index.js';

const DISMISSAL_LABELS = {
  [DISMISSAL_TYPES.BOWLED]: 'bowled',
  [DISMISSAL_TYPES.CAUGHT]: 'caught',
  [DISMISSAL_TYPES.LBW]: 'LBW',
  [DISMISSAL_TYPES.RUN_OUT]: 'run out',
  [DISMISSAL_TYPES.STUMPED]: 'stumped',
  [DISMISSAL_TYPES.HIT_WICKET]: 'hit wicket',
  [DISMISSAL_TYPES.RETIRED_OUT]: 'retired out',
  [DISMISSAL_TYPES.OBSTRUCTING_FIELD]: 'obstructing the field',
};

export function formatDismissalText({ dismissalType, bowlerName, fielderName }) {
  switch (dismissalType) {
    case DISMISSAL_TYPES.BOWLED:
      return `b ${bowlerName}`;
    case DISMISSAL_TYPES.CAUGHT:
      return fielderName ? `c ${fielderName} b ${bowlerName}` : `c & b ${bowlerName}`;
    case DISMISSAL_TYPES.LBW:
      return `lbw b ${bowlerName}`;
    case DISMISSAL_TYPES.STUMPED:
      return fielderName ? `st ${fielderName} b ${bowlerName}` : `st b ${bowlerName}`;
    case DISMISSAL_TYPES.HIT_WICKET:
      return `hit wkt b ${bowlerName}`;
    case DISMISSAL_TYPES.RUN_OUT:
      return fielderName ? `run out (${fielderName})` : 'run out';
    case DISMISSAL_TYPES.RETIRED_OUT:
      return 'retired out';
    case DISMISSAL_TYPES.OBSTRUCTING_FIELD:
      return 'obstructing the field';
    default:
      return 'out';
  }
}

export function generateBallCommentary({
  bowlerName = 'Bowler',
  strikerName = 'Batter',
  dismissedName = null,
  fielderName = null,
  deliveryType,
  batterRuns = 0,
  extras = {},
  totalRuns = 0,
  isFreeHit = false,
  wicket = null,
  rules = {},
  overCompleted = false,
  isMaidenOver = false,
}) {
  const prefix = `${bowlerName} to ${strikerName}`;
  const freeHitTag = isFreeHit ? ' (Free hit)' : '';
  let text = '';

  if (wicket?.isWicket) {
    const label = DISMISSAL_LABELS[wicket.dismissalType] || 'out';
    const outBatter = dismissedName || strikerName;
    const fielderSuffix = fielderName ? ` by ${fielderName}` : '';
    const extraPrefix =
      deliveryType === 'wide'
        ? 'Wide ball, '
        : deliveryType === 'no_ball'
          ? 'No-ball, '
          : '';
    text = `${prefix}${freeHitTag}: ${extraPrefix}WICKET! ${outBatter} is ${label}${fielderSuffix}.`;
  } else if (deliveryType === 'wide') {
    const runExtra = Math.max(0, totalRuns - (rules.wideRuns ?? 1));
    text =
      runExtra > 0
        ? `${prefix}: Wide ball, ${runExtra} extra run${runExtra === 1 ? '' : 's'} taken.`
        : `${prefix}: Wide delivery.`;
  } else if (deliveryType === 'no_ball') {
    if (batterRuns >= (rules.sixRuns ?? 6)) {
      text = `${prefix}: NO-BALL! Dispatched for a massive six!`;
    } else if (batterRuns >= (rules.boundaryRuns ?? 4)) {
      text = `${prefix}: NO-BALL! Driven away for a boundary!`;
    } else if (batterRuns > 0) {
      text = `${prefix}: No-ball, ${batterRuns} run${batterRuns === 1 ? '' : 's'} off the bat.`;
    } else if (extras.byes > 0) {
      text = `${prefix}: No-ball, ${extras.byes} bye${extras.byes === 1 ? '' : 's'}.`;
    } else if (extras.legByes > 0) {
      text = `${prefix}: No-ball, ${extras.legByes} leg bye${extras.legByes === 1 ? '' : 's'}.`;
    } else {
      text = `${prefix}: No-ball!${rules.freeHitOnNoBall ? ' Free hit coming up.' : ''}`;
    }
  } else if (deliveryType === 'bye') {
    text = `${prefix}${freeHitTag}: ${extras.byes} bye${extras.byes === 1 ? '' : 's'} taken.`;
  } else if (deliveryType === 'leg_bye') {
    text = `${prefix}${freeHitTag}: ${extras.legByes} leg bye${extras.legByes === 1 ? '' : 's'}.`;
  } else if (deliveryType === 'penalty') {
    text = `${extras.penalty ?? totalRuns} penalty run${totalRuns === 1 ? '' : 's'} awarded to the batting side.`;
  } else if (batterRuns === 0) {
    text = `${prefix}${freeHitTag}: Dot ball, good delivery.`;
  } else if (batterRuns === 1) {
    text = `${prefix}${freeHitTag}: Single taken.`;
  } else if (batterRuns === 2) {
    text = `${prefix}${freeHitTag}: Two runs taken comfortably.`;
  } else if (batterRuns === 3) {
    text = `${prefix}${freeHitTag}: Three runs, sharp running between the wickets.`;
  } else if (batterRuns >= (rules.sixRuns ?? 6)) {
    text = `${prefix}${freeHitTag}: Massive six! Cleared the boundary.`;
  } else if (batterRuns >= (rules.boundaryRuns ?? 4)) {
    text = `${prefix}${freeHitTag}: Beautiful boundary for ${batterRuns}!`;
  } else {
    text = `${prefix}${freeHitTag}: ${batterRuns} runs.`;
  }

  if (overCompleted && isMaidenOver) {
    text += ' Maiden over!';
  }

  return text;
}
