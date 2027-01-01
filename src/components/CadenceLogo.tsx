import { useId } from 'react';

interface CadenceLogoProps {
  className?: string;
}

export function CadenceLogo({ className = 'w-7 h-7' }: CadenceLogoProps) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="16" y1="8" x2="112" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#172038" />
          <stop offset="55%" stopColor="#0C1324" />
          <stop offset="100%" stopColor="#070B14" />
        </linearGradient>
        <radialGradient id={`${uid}-top`} cx="32%" cy="18%" r="65%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0C1324" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-dotglow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-c`} x1="28" y1="30" x2="86" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="65%" stopColor="#BAE6FD" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={`${uid}-w`} x1="88" y1="40" x2="100" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#818CF8" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id={`${uid}-d`} x1="60" y1="54" x2="78" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="30" fill={`url(#${uid}-bg)`} />
      <rect x="4" y="4" width="120" height="120" rx="30" fill={`url(#${uid}-top)`} />
      <rect x="5" y="5" width="118" height="118" rx="29" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="2" />
      <circle cx="67" cy="64" r="24" fill={`url(#${uid}-dotglow)`} />
      <path
        d="M81 42.5A30 30 0 1 0 81 85.5"
        stroke={`url(#${uid}-c)`}
        strokeWidth="14.5"
        strokeLinecap="round"
      />
      <path
        d="M95.5 46A34 34 0 0 1 95.5 82"
        stroke={`url(#${uid}-w)`}
        strokeWidth="8"
        strokeLinecap="round"
      />
      <circle cx="67" cy="64" r="10.5" fill={`url(#${uid}-d)`} />
    </svg>
  );
}
