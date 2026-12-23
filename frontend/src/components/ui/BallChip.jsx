export function BallChip({ ball, size = 'md' }) {
  const chip = ball?.chip ?? String(ball ?? '0');
  const isWicket = Boolean(ball?.isWicket) || chip === 'W' || chip.endsWith('+W');
  const isSix = !isWicket && chip === '6';
  const isFour = !isWicket && chip === '4';
  const isExtra =
    !isWicket &&
    (chip.startsWith('Wd') ||
      chip.startsWith('Nb') ||
      chip.startsWith('B') ||
      chip.startsWith('Lb') ||
      chip.startsWith('P'));

  let styleClass =
    'border-[var(--border-default)] bg-[var(--surface-muted)] text-[var(--text-primary)]';

  if (isWicket) {
    styleClass = 'border-[#D94343] bg-[#D94343] text-white';
  } else if (isSix) {
    styleClass = 'border-[#173D30] bg-[#173D30] text-[#B9E889]';
  } else if (isFour) {
    styleClass =
      'border-[#16875B]/50 bg-[#16875B]/15 text-[#16875B] dark:border-[#22A874]/60 dark:text-[#6EE7B7]';
  } else if (isExtra) {
    styleClass =
      'border-[#B07A22]/40 bg-[#B07A22]/10 text-[#8F5E0E] dark:border-[#E2B25C]/40 dark:text-[#F3CA7E]';
  }

  const sizeClass =
    size === 'sm' ? 'h-7 min-w-7 px-1.5 text-[11px]' : 'h-8 min-w-8 px-2 text-xs';

  return (
    <span
      className={`tabular-score inline-flex shrink-0 items-center justify-center rounded-sm border font-bold leading-none ${styleClass} ${sizeClass}`}
      title={ball?.oversDisplay ? `Over ${ball.oversDisplay}` : undefined}
    >
      {chip}
    </span>
  );
}
