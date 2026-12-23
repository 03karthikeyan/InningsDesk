const VARIANT_CLASSES = {
  primary:
    'bg-[#173D30] text-[#F5F7F4] border border-[#173D30] hover:bg-[#245744] disabled:opacity-50',
  secondary:
    'bg-[var(--surface-panel)] text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--surface-muted)] disabled:opacity-50',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)] disabled:opacity-50',
  danger:
    'bg-[#D94343] text-white border border-[#D94343] hover:bg-[#BF3535] disabled:opacity-50',
  dangerOutline:
    'bg-transparent text-[#D94343] border border-[#D94343]/40 hover:bg-[#D94343]/10 dark:text-[#FCA5A5] disabled:opacity-50',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-sm font-semibold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <>
          <span
            className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
            aria-hidden="true"
          />
          <span>Working...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
