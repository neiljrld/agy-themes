import { useId } from 'react';

interface AgyLogoProps {
  readonly className?: string;
  readonly staticMark?: boolean;
}

/**
 * AgyThemes brand mark:
 * Google Antigravity's sweeping open-bottom A-arch
 * (`#3186FF` -> `#FC413D` -> `#FFE432` -> `#00B95C` -> `#3186FF`)
 * framing an expressive, larger peeking mole mascot with rosy cheeks
 * and a bold, unmistakable artist's paintbrush dipped in Antigravity colors.
 * Pure SVG gradients with `useId()` isolation and zero `<filter>` blurs.
 */
export function AgyLogo({
  className = 'h-8 w-8',
  staticMark = false,
}: AgyLogoProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const archGrad = `agy-arch-${uid}`;
  const bodyGrad = `agy-cm-body-${uid}`;
  const muzzleGrad = `agy-cm-muzzle-${uid}`;
  const handleGrad = `agy-cm-handle-${uid}`;
  const ferruleGrad = `agy-cm-ferrule-${uid}`;
  const bristleGrad = `agy-cm-bristle-${uid}`;

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`${staticMark ? '' : 'agy-logo-float '}${className}`}
    >
      <defs>
        {/* Antigravity spectrum arch */}
        <linearGradient
          id={archGrad}
          gradientUnits="userSpaceOnUse"
          x1="4"
          y1="28"
          x2="32"
          y2="10"
        >
          <stop offset="0%" stopColor="#3186ff" />
          <stop offset="32%" stopColor="#fc413d" />
          <stop offset="62%" stopColor="#ffe432" />
          <stop offset="85%" stopColor="#00b95c" />
          <stop offset="100%" stopColor="#3186ff" />
        </linearGradient>

        {/* Warm cozy mole fur */}
        <radialGradient id={bodyGrad} cx="46%" cy="30%" r="74%">
          <stop offset="0%" stopColor="#fff6ea" />
          <stop offset="56%" stopColor="#efc7a2" />
          <stop offset="100%" stopColor="#c57f59" />
        </radialGradient>

        {/* Soft cream muzzle highlight */}
        <radialGradient id={muzzleGrad} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#fffcf7" />
          <stop offset="100%" stopColor="#f5ddc5" />
        </radialGradient>

        {/* Bold paintbrush handle, ferrule & bristle tip */}
        <linearGradient
          id={handleGrad}
          gradientUnits="userSpaceOnUse"
          x1="-1.5"
          y1="-6"
          x2="1.5"
          y2="-6"
        >
          <stop offset="0%" stopColor="#1b54b5" />
          <stop offset="48%" stopColor="#3186ff" />
          <stop offset="100%" stopColor="#1f5ec7" />
        </linearGradient>
        <linearGradient
          id={ferruleGrad}
          gradientUnits="userSpaceOnUse"
          x1="-1.6"
          y1="0"
          x2="1.6"
          y2="0"
        >
          <stop offset="0%" stopColor="#bfc8d6" />
          <stop offset="50%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#9aa7bd" />
        </linearGradient>
        <linearGradient
          id={bristleGrad}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="1.2"
          x2="0"
          y2="8.5"
        >
          <stop offset="0%" stopColor="#ffe432" />
          <stop offset="48%" stopColor="#00b95c" />
          <stop offset="100%" stopColor="#fc413d" />
        </linearGradient>
      </defs>

      {/* Sweeping Antigravity open-bottom A-arch framing the mole */}
      <path
        d="M3.6 30.2C6.8 16.2 11.6 4.6 18 4.6C24.4 4.6 29.2 16.2 32.4 30.2C29.4 30.4 27.3 29.4 25.8 27.1C24.1 24.4 21.3 23 18 23C14.7 23 11.9 24.4 10.2 27.1C8.7 29.4 6.6 30.4 3.6 30.2Z"
        fill={`url(#${archGrad})`}
      />

      {/* Rounded cute mole ears peeking cleanly inside the arch */}
      <circle
        cx="12.2"
        cy="15.2"
        r="2.55"
        fill={`url(#${bodyGrad})`}
        stroke="#8d5539"
        strokeOpacity="0.45"
        strokeWidth="0.75"
      />
      <circle cx="12.2" cy="15.3" r="1.2" fill="#f6b3a6" fillOpacity="0.75" />
      <circle
        cx="23.8"
        cy="15.2"
        r="2.55"
        fill={`url(#${bodyGrad})`}
        stroke="#8d5539"
        strokeOpacity="0.45"
        strokeWidth="0.75"
      />
      <circle cx="23.8" cy="15.3" r="1.2" fill="#f6b3a6" fillOpacity="0.75" />

      {/* Larger, unmistakable cute mole head centered inside the arch */}
      <path
        d="M10.2 30.2C10.5 20.4 13.4 13.6 18 13.5C22.6 13.6 25.5 20.4 25.8 30.2C23.5 31.6 12.5 31.6 10.2 30.2Z"
        fill={`url(#${bodyGrad})`}
        stroke="#8d5539"
        strokeOpacity="0.5"
        strokeWidth="0.85"
        strokeLinejoin="round"
      />

      {/* Warm cream muzzle patch */}
      <ellipse
        cx="18"
        cy="25.2"
        rx="4.6"
        ry="3.1"
        fill={`url(#${muzzleGrad})`}
      />

      {/* Forehead highlight */}
      <path
        d="M14.8 16.5C16.5 15.5 19.5 15.5 21.2 16.5"
        stroke="#fffaf2"
        strokeOpacity="0.78"
        strokeWidth="1.1"
        strokeLinecap="round"
      />

      {/* Expressive dark eyes with crisp catchlights + soft rosy cheeks */}
      <circle cx="14.9" cy="21" r="1.45" fill="#1e1815" />
      <circle cx="21.1" cy="21" r="1.45" fill="#1e1815" />
      <circle cx="15.4" cy="20.45" r="0.5" fill="#ffffff" />
      <circle cx="21.6" cy="20.45" r="0.5" fill="#ffffff" />
      <ellipse
        cx="13.2"
        cy="23.4"
        rx="1.25"
        ry="0.75"
        fill="#fc7b72"
        fillOpacity="0.5"
      />
      <ellipse
        cx="22.8"
        cy="23.4"
        rx="1.25"
        ry="0.75"
        fill="#fc7b72"
        fillOpacity="0.5"
      />

      {/* Distinct cute coral mole nose */}
      <ellipse cx="18" cy="23.9" rx="2.05" ry="1.35" fill="#fc413d" />
      <ellipse
        cx="17.45"
        cy="23.45"
        rx="0.7"
        ry="0.34"
        fill="#ffe0df"
        fillOpacity="0.9"
      />

      {/* Cute little smile */}
      <path
        d="M16.4 26.1Q18 27.2 19.6 26.1"
        stroke="#7a4830"
        strokeOpacity="0.7"
        strokeWidth="0.75"
        strokeLinecap="round"
      />

      {/* Bold, unmistakable diagonal artist's paintbrush */}
      <g transform="translate(27.5 22.8) rotate(32)">
        <path
          d="M-1.5 -1.4C-1.65 -5.4 -1.05 -9.8 0 -11.8C1.05 -9.8 1.65 -5.4 1.5 -1.4Z"
          fill={`url(#${handleGrad})`}
        />
        <path
          d="M-0.5 -2.4C-0.52 -5.8 -0.35 -8.8 0 -10.3"
          stroke="#b8d5ff"
          strokeOpacity="0.6"
          strokeWidth="0.5"
          strokeLinecap="round"
        />
        <rect
          x="-1.6"
          y="-1.5"
          width="3.2"
          height="3"
          rx="0.45"
          fill={`url(#${ferruleGrad})`}
          stroke="#64748b"
          strokeOpacity="0.5"
          strokeWidth="0.35"
        />
        <path
          d="M-1.55 1.5C-2.85 2.85 -2.95 5.25 -1.3 6.95C-0.6 7.7 -0.2 8.25 0 8.5C0.2 8.25 0.6 7.7 1.3 6.95C2.95 5.25 2.85 2.85 1.55 1.5Z"
          fill={`url(#${bristleGrad})`}
          stroke="#1b63cc"
          strokeOpacity="0.35"
          strokeWidth="0.35"
        />
        <path
          d="M-0.9 2.4C-1.35 3.8 -1.15 5.3 -0.45 6.5"
          stroke="#ffffff"
          strokeOpacity="0.65"
          strokeWidth="0.48"
          strokeLinecap="round"
        />
      </g>

      {/* Warm mole paw gripping the brush */}
      <ellipse
        cx="25.9"
        cy="23.5"
        rx="1.85"
        ry="1.4"
        transform="rotate(-16 25.9 23.5)"
        fill={`url(#${bodyGrad})`}
        stroke="#8d5539"
        strokeOpacity="0.55"
        strokeWidth="0.7"
      />
    </svg>
  );
}
