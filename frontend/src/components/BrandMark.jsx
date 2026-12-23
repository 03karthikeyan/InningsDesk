export function BrandMark({ className = 'h-7 w-7' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="6" fill="#173D30" />
      <rect x="9" y="8" width="2.4" height="16" rx="1" fill="#F5F7F4" />
      <rect x="14.8" y="8" width="2.4" height="16" rx="1" fill="#F5F7F4" />
      <rect x="20.6" y="8" width="2.4" height="16" rx="1" fill="#F5F7F4" />
      <rect x="8.5" y="7" width="7" height="2" rx="0.8" fill="#B9E889" />
      <rect x="16.5" y="7" width="7" height="2" rx="0.8" fill="#B9E889" />
    </svg>
  );
}
