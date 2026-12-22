import { useId } from 'react';

interface AgyLogoProps {
  readonly className?: string;
}

/**
 * Centered, modern brushstroke AgyThemes mark:
 * a symmetric peeking mole / Antigravity arch holding a plump, round-belly
 * watercolor paintbrush resting on a fresh peach-to-sage horizon stroke.
 * Uses pure SVG gradients with `useId()` isolation and zero `<filter>` blurs
 * for crisp 60 FPS rendering on both dark espresso and warm linen canvases.
 */
export function AgyLogo({ className = 'h-7 w-7' }: AgyLogoProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyGrad = `agy-cm-body-${uid}`;
  const shadeGrad = `agy-cm-shade-${uid}`;
  const swooshGrad = `agy-cm-swoosh-${uid}`;
  const handleGrad = `agy-cm-handle-${uid}`;
  const ferruleGrad = `agy-cm-ferrule-${uid}`;
  const bristleGrad = `agy-cm-bristle-${uid}`;

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`agy-logo-float ${className}`}
    >
      <defs>
        <radialGradient id={bodyGrad} cx="46%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#fff5e8" />
          <stop offset="56%" stopColor="#f2caa8" />
          <stop offset="100%" stopColor="#d18b66" />
        </radialGradient>
        <linearGradient
          id={shadeGrad}
          gradientUnits="userSpaceOnUse"
          x1="10"
          y1="26"
          x2="26"
          y2="10"
        >
          <stop offset="0%" stopColor="#7a513e" stopOpacity="0.3" />
          <stop offset="55%" stopColor="#e8a882" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#fff6ec" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient
          id={swooshGrad}
          gradientUnits="userSpaceOnUse"
          x1="5"
          y1="27"
          x2="31"
          y2="27"
        >
          <stop offset="0%" stopColor="#e39a72" />
          <stop offset="50%" stopColor="#89c5b9" />
          <stop offset="100%" stopColor="#529e93" />
        </linearGradient>
        <linearGradient
          id={handleGrad}
          gradientUnits="userSpaceOnUse"
          x1="-1.5"
          y1="-6"
          x2="1.5"
          y2="-6"
        >
          <stop offset="0%" stopColor="#7a513d" />
          <stop offset="45%" stopColor="#c9885f" />
          <stop offset="100%" stopColor="#8f5c43" />
        </linearGradient>
        <linearGradient
          id={ferruleGrad}
          gradientUnits="userSpaceOnUse"
          x1="-1.6"
          y1="0"
          x2="1.6"
          y2="0"
        >
          <stop offset="0%" stopColor="#c9bfb2" />
          <stop offset="45%" stopColor="#faf4ec" />
          <stop offset="100%" stopColor="#b9ada0" />
        </linearGradient>
        <linearGradient
          id={bristleGrad}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="1.4"
          x2="0"
          y2="7.8"
        >
          <stop offset="0%" stopColor="#e8d6c0" />
          <stop offset="38%" stopColor="#9cd3c6" />
          <stop offset="100%" stopColor="#3f8a7f" />
        </linearGradient>
      </defs>

      {/* Balanced left watercolor droplets */}
      <circle cx="7.4" cy="14" r="1.25" fill="#89c5b9" fillOpacity="0.92" />
      <circle cx="6.2" cy="18.2" r="0.85" fill="#eab08d" fillOpacity="0.88" />

      {/* Symmetric rounded mole ears (centered around x = 18) */}
      <circle
        cx="12.6"
        cy="10.6"
        r="2.6"
        fill={`url(#${bodyGrad})`}
        stroke="#a86d50"
        strokeOpacity="0.45"
        strokeWidth="0.9"
      />
      <circle
        cx="23.4"
        cy="10.6"
        r="2.6"
        fill={`url(#${bodyGrad})`}
        stroke="#a86d50"
        strokeOpacity="0.45"
        strokeWidth="0.9"
      />

      {/* Dead-centered Antigravity arch / peeking mole body */}
      <path
        d="M9.6 26.4C9.8 15.8 12.6 8.2 18 8C23.4 8.2 26.2 15.8 26.4 26.4L9.6 26.4Z"
        fill={`url(#${bodyGrad})`}
      />
      <path
        d="M9.6 26.4C9.8 15.8 12.6 8.2 18 8C23.4 8.2 26.2 15.8 26.4 26.4"
        fill={`url(#${shadeGrad})`}
        stroke="#a86d50"
        strokeOpacity="0.46"
        strokeWidth="1"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Centered sunlit forehead highlight */}
      <path
        d="M14 11.4C15.9 10.2 20.1 10.2 22 11.4"
        stroke="#fffaf2"
        strokeOpacity="0.72"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Symmetric cute mole face (centered on x = 18) */}
      <circle cx="15.2" cy="16.8" r="1.35" fill="#2b211c" />
      <circle cx="20.8" cy="16.8" r="1.35" fill="#2b211c" />
      <circle cx="15.65" cy="16.3" r="0.42" fill="#fffaf3" />
      <circle cx="21.25" cy="16.3" r="0.42" fill="#fffaf3" />
      <ellipse cx="18" cy="19.3" rx="2.1" ry="1.35" fill="#e07c76" />
      <ellipse
        cx="17.45"
        cy="18.85"
        rx="0.72"
        ry="0.35"
        fill="#ffd9d4"
        fillOpacity="0.78"
      />

      {/* Unmistakable symmetric round-belly artist's paintbrush */}
      <g transform="translate(25.4 18.4) rotate(28)">
        {/* Smoothly tapered wooden brush handle */}
        <path
          d="M-1.35 -1.4C-1.5 -5.2 -0.95 -9.4 0 -11.4C0.95 -9.4 1.5 -5.2 1.35 -1.4Z"
          fill={`url(#${handleGrad})`}
        />
        {/* Handle highlight */}
        <path
          d="M-0.45 -2.2C-0.48 -5.4 -0.32 -8.2 0 -9.9"
          stroke="#f3c7a2"
          strokeOpacity="0.45"
          strokeWidth="0.45"
          strokeLinecap="round"
        />
        {/* Metallic cream ferrule collar with crimp lines */}
        <rect
          x="-1.5"
          y="-1.5"
          width="3"
          height="3"
          rx="0.4"
          fill={`url(#${ferruleGrad})`}
          stroke="#8a7d71"
          strokeOpacity="0.45"
          strokeWidth="0.35"
        />
        <line
          x1="-1.35"
          y1="-0.3"
          x2="1.35"
          y2="-0.3"
          stroke="#8a7d71"
          strokeOpacity="0.5"
          strokeWidth="0.35"
        />
        <line
          x1="-1.35"
          y1="0.85"
          x2="1.35"
          y2="0.85"
          stroke="#8a7d71"
          strokeOpacity="0.5"
          strokeWidth="0.35"
        />
        {/* Plump bulbous sable/watercolor bristle belly swelling wider than ferrule */}
        <path
          d="M-1.45 1.4C-2.65 2.7 -2.75 4.9 -1.2 6.5C-0.55 7.2 -0.18 7.75 0 7.95C0.18 7.75 0.55 7.2 1.2 6.5C2.75 4.9 2.65 2.7 1.45 1.4Z"
          fill={`url(#${bristleGrad})`}
          stroke="#3b7d73"
          strokeOpacity="0.35"
          strokeWidth="0.35"
        />
        {/* Delicate bristle tuft sheen lines */}
        <path
          d="M-0.85 2.3C-1.25 3.6 -1.1 5 -0.45 6.1"
          stroke="#f0fbf8"
          strokeOpacity="0.55"
          strokeWidth="0.45"
          strokeLinecap="round"
        />
        <path
          d="M0.7 2.5C1 3.7 0.85 4.9 0.35 5.9"
          stroke="#306b62"
          strokeOpacity="0.32"
          strokeWidth="0.4"
          strokeLinecap="round"
        />
      </g>

      {/* Cute little mole paw holding the brush handle */}
      <ellipse
        cx="24.5"
        cy="18.2"
        rx="1.8"
        ry="1.4"
        transform="rotate(-18 24.5 18.2)"
        fill={`url(#${bodyGrad})`}
        stroke="#a86d50"
        strokeOpacity="0.5"
        strokeWidth="0.7"
      />

      {/* Centered opaque peach-to-sage watercolor horizon brushstroke */}
      <path
        d="M5 27.4Q18 24.2 31 27.4"
        stroke={`url(#${swooshGrad})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
