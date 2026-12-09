export function BrandLogo({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="OmniAI Hub Logo"
    >
      <defs>
        <linearGradient id="omniaiBrandGrad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="55%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#omniaiBrandGrad)" />
      <circle cx="32" cy="32" r="15" stroke="#ffffff" strokeWidth="2.5" strokeOpacity="0.9" />
      <path
        d="M32 13V21M32 43V51M13 32H21M43 32H51"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <path
        d="M32 23L34.7 29.3L41 32L34.7 34.7L32 41L29.3 34.7L23 32L29.3 29.3L32 23Z"
        fill="#ffffff"
      />
    </svg>
  );
}
