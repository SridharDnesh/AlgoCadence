import { useId } from 'react';
import { cn } from '@/lib/utils';

interface LogoMarkProps {
  size?: number;
  className?: string;
}

/** AlgoCadence brand emblem combining code braces with an ascending cadence progression. */
export function LogoMark({ size = 28, className }: LogoMarkProps) {
  const uid = useId();
  const glowId = `${uid}-glow`;
  const barId = `${uid}-bars`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('shrink-0 select-none', className)}
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="0%" r="85%">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#09090b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={barId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="55%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>

      <rect x="1" y="1" width="30" height="30" rx="8" fill="#09090b" />
      <rect x="1" y="1" width="30" height="30" rx="8" fill={`url(#${glowId})`} />
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        stroke="#27272a"
        strokeWidth="1.25"
      />

      <path
        d="M9.5 9.5C7.6 9.5 7.4 10.7 7.4 12.2V14C7.4 15.1 6.1 16 6.1 16C6.1 16 7.4 16.9 7.4 18V19.8C7.4 21.3 7.6 22.5 9.5 22.5"
        stroke="#f4f4f5"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <rect
        x="11.2"
        y="17.5"
        width="2.4"
        height="5"
        rx="1.2"
        fill="#10b981"
        fillOpacity="0.72"
      />
      <rect x="14.8" y="13.5" width="2.4" height="9" rx="1.2" fill="#10b981" />
      <rect x="18.4" y="9.5" width="2.4" height="13" rx="1.2" fill={`url(#${barId})`} />

      <path
        d="M22.5 9.5C24.4 9.5 24.6 10.7 24.6 12.2V14C24.6 15.1 25.9 16 25.9 16C25.9 16 24.6 16.9 24.6 18V19.8C24.6 21.3 24.4 22.5 22.5 22.5"
        stroke="#f4f4f5"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
