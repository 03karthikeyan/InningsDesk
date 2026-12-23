const VARIANT_CLASSES = {
  neutral:
    'border-[var(--border-default)] bg-[var(--surface-muted)] text-[var(--text-secondary)]',
  success:
    'border-[#16875B]/25 bg-[#16875B]/10 text-[#16875B] dark:border-[#22A874]/35 dark:bg-[#22A874]/15 dark:text-[#6EE7B7]',
  danger:
    'border-[#D94343]/25 bg-[#D94343]/10 text-[#D94343] dark:border-[#E45C5C]/35 dark:bg-[#E45C5C]/15 dark:text-[#FCA5A5]',
  live:
    'border-[#173D30]/30 bg-[#173D30] text-[#B9E889] dark:border-[#B9E889]/30 dark:bg-[#173D30] dark:text-[#B9E889]',
};

const DOT_CLASSES = {
  neutral: 'bg-[var(--text-secondary)]',
  success: 'bg-[#16875B] dark:bg-[#22A874]',
  danger: 'bg-[#D94343] dark:bg-[#E45C5C]',
  live: 'bg-[#B9E889]',
};

export function StatusBadge({ variant = 'neutral', label, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[variant] || DOT_CLASSES.neutral}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
