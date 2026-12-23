import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const STYLES = {
  error:
    'border-[#D94343]/30 bg-[#D94343]/8 text-[#B52F2F] dark:border-[#E45C5C]/40 dark:bg-[#E45C5C]/15 dark:text-[#FCA5A5]',
  success:
    'border-[#16875B]/30 bg-[#16875B]/8 text-[#126B48] dark:border-[#22A874]/40 dark:bg-[#22A874]/15 dark:text-[#6EE7B7]',
  info:
    'border-[#173D30]/25 bg-[#173D30]/6 text-[#173D30] dark:border-[#B9E889]/30 dark:bg-[#173D30]/40 dark:text-[#D9F0BE]',
};

const ICONS = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
};

export function AlertBanner({ variant = 'info', message, onDismiss, className = '' }) {
  if (!message) return null;
  const Icon = ICONS[variant] || Info;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-sm border px-3.5 py-2.5 text-xs font-medium ${STYLES[variant] || STYLES.info} ${className}`}
    >
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 underline opacity-80 hover:opacity-100"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
