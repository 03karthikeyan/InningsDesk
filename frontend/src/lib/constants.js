export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

export const OVERS_PRESETS = [5, 6, 8, 10, 12, 15, 20];

export const MATCH_STATUS = Object.freeze({
  UPCOMING: 'upcoming',
  LIVE: 'live',
  COMPLETED: 'completed',
  ABANDONED: 'abandoned',
});

export const DISMISSAL_OPTIONS = [
  { value: 'bowled', label: 'Bowled' },
  { value: 'caught', label: 'Caught' },
  { value: 'lbw', label: 'LBW' },
  { value: 'run_out', label: 'Run Out' },
  { value: 'stumped', label: 'Stumped' },
  { value: 'hit_wicket', label: 'Hit Wicket' },
  { value: 'retired_out', label: 'Retired Out' },
  { value: 'obstructing_field', label: 'Obstructing Field' },
];

export const EXTRA_OPTIONS = [
  { value: 'wide', label: 'Wide', short: 'Wd' },
  { value: 'no_ball', label: 'No-Ball', short: 'Nb' },
  { value: 'bye', label: 'Bye', short: 'B' },
  { value: 'leg_bye', label: 'Leg Bye', short: 'Lb' },
  { value: 'penalty', label: 'Penalty', short: 'P' },
];

export function formatMatchDate(dateStr) {
  if (!dateStr) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return String(dateStr);
  }
}

export function getPublicMatchUrl(publicId) {
  return `${window.location.origin}/match/${publicId}`;
}
