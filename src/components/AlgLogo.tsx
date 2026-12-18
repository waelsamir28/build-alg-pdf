import React from 'react';

interface AlgLogoProps {
  size?: number;
  className?: string;
}

export const AlgLogo: React.FC<AlgLogoProps> = ({ size = 32, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ALG - PDF STUDIO Logo"
    >
      <defs>
        <linearGradient id="algBackSheet" x1="20" y1="8" x2="54" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="algFrontSheet" x1="8" y1="14" x2="46" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <linearGradient id="algFold" x1="32" y1="16" x2="44" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>

      {/* Back frosted titanium sheet */}
      <g transform="rotate(9 36 30)">
        <rect
          x="22"
          y="7"
          width="30"
          height="40"
          rx="5"
          fill="url(#algBackSheet)"
          fillOpacity="0.88"
          stroke="rgba(226,232,240,0.45)"
          strokeWidth="1.2"
        />
      </g>

      {/* Front sapphire electric document sheet */}
      <g transform="rotate(-7 26 36)">
        <path
          d="M11 20C11 17.2386 13.2386 15 16 15H33L44 26V51C44 53.7614 41.7614 56 39 56H16C13.2386 56 11 53.7614 11 51V20Z"
          fill="url(#algFrontSheet)"
          stroke="rgba(186,230,253,0.6)"
          strokeWidth="1.2"
        />
        {/* Folded corner */}
        <path
          d="M33 15V22.5C33 24.433 34.567 26 36.5 26H44L33 15Z"
          fill="url(#algFold)"
        />
        {/* Crisp stylized document lines */}
        <rect x="17" y="32" width="20" height="3.2" rx="1.6" fill="rgba(255,255,255,0.92)" />
        <rect x="17" y="39" width="16" height="3.2" rx="1.6" fill="rgba(224,242,254,0.82)" />
        <rect x="17" y="46" width="11" height="3.2" rx="1.6" fill="rgba(186,230,253,0.72)" />
      </g>
    </svg>
  );
};
