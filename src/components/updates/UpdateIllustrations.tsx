// Author: EuMuno (@eumuno)

import { useId } from 'react';
import type { AnnouncementIllustrationKey } from '../../data/announcements';

interface UpdateIllustrationProps {
  kind: AnnouncementIllustrationKey;
  className?: string;
}

/**
 * Editorial monochrome SVG illustrations designed to sit directly on the
 * surface (no inner box/card). Gradients strictly fade the same `currentColor`
 * via opacity so they blend smoothly in light, dark, and high-contrast themes.
 */
export function UpdateIllustration({
  kind,
  className = '',
}: UpdateIllustrationProps) {
  const uid = useId().replace(/:/g, '');

  if (kind === 'd20') {
    const auraId = `lk-d20-aura-${uid}`;
    const topFacetId = `lk-d20-top-${uid}`;
    const rightFacetId = `lk-d20-right-${uid}`;
    const centerFacetId = `lk-d20-center-${uid}`;
    const bottomFacetId = `lk-d20-bottom-${uid}`;
    const fadeStrokeId = `lk-d20-stroke-${uid}`;

    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        aria-hidden="true"
        className={`text-ink ${className}`}
      >
        <defs>
          {/* Soft radial halo fading into transparency */}
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="65%" stopColor="currentColor" stopOpacity="0.04" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          {/* Facet opacity gradients (single color fading cleanly) */}
          <linearGradient id={topFacetId} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={rightFacetId} x1="100%" y1="15%" x2="10%" y2="85%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id={centerFacetId} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.08" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={bottomFacetId} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id={fadeStrokeId} x1="15%" y1="10%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.92" />
            <stop offset="70%" stopColor="currentColor" stopOpacity="0.72" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.32" />
          </linearGradient>
        </defs>

        {/* Subtle editorial halo */}
        <circle cx="64" cy="64" r="54" fill={`url(#${auraId})`} />

        {/* Subtle tilted D20 icosahedron with accurate geometry */}
        <g transform="rotate(-7 64 64)">
          {/* Outer regular hexagon vertices:
              Top (64,14), TopRight (107.3,39), BottomRight (107.3,89),
              Bottom (64,114), BottomLeft (20.7,89), TopLeft (20.7,39)
              Inner equilateral triangle:
              Top (64,34), BottomRight (90,79), BottomLeft (38,79) */}

          {/* Soft 3D shading on selected facets */}
          <polygon
            points="64,14 20.7,39 64,34"
            fill={`url(#${topFacetId})`}
          />
          <polygon
            points="64,14 107.3,39 64,34"
            fill={`url(#${rightFacetId})`}
          />
          <polygon
            points="107.3,39 107.3,89 90,79"
            fill={`url(#${rightFacetId})`}
          />
          <polygon
            points="90,79 107.3,89 64,114"
            fill={`url(#${bottomFacetId})`}
          />
          <polygon
            points="38,79 90,79 64,114"
            fill={`url(#${bottomFacetId})`}
          />
          <polygon
            points="64,34 90,79 38,79"
            fill={`url(#${centerFacetId})`}
          />

          {/* Outer contour with gentle fade toward the bottom-right */}
          <polygon
            points="64,14 107.3,39 107.3,89 64,114 20.7,89 20.7,39"
            stroke={`url(#${fadeStrokeId})`}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />

          {/* Inner facet lines */}
          <g
            stroke="currentColor"
            strokeWidth="1.1"
            strokeOpacity="0.45"
            strokeLinejoin="round"
          >
            <polygon points="64,34 90,79 38,79" fill="none" strokeOpacity="0.65" />
            <line x1="64" y1="14" x2="64" y2="34" />
            <line x1="20.7" y1="39" x2="64" y2="34" />
            <line x1="107.3" y1="39" x2="64" y2="34" />
            <line x1="20.7" y1="39" x2="38" y2="79" />
            <line x1="107.3" y1="39" x2="90" y2="79" />
            <line x1="20.7" y1="89" x2="38" y2="79" />
            <line x1="107.3" y1="89" x2="90" y2="79" />
            <line x1="64" y1="114" x2="38" y2="79" />
            <line x1="64" y1="114" x2="90" y2="79" />
          </g>

          {/* Natural 20 */}
          <text
            x="64"
            y="69"
            textAnchor="middle"
            fill="currentColor"
            fillOpacity="0.92"
            fontFamily="var(--font-serif)"
            fontSize="19"
            fontWeight="600"
            letterSpacing="-0.03em"
          >
            20
          </text>
        </g>

        {/* Minimal celestial accents */}
        <path
          d="M17 24 C17.6 28 19 29.4 23 30 C19 30.6 17.6 32 17 36 C16.4 32 15 30.6 11 30 C15 29.4 16.4 28 17 24 Z"
          fill="currentColor"
          fillOpacity="0.55"
        />
        <path
          d="M111 20 C111.4 22.8 112.2 23.6 115 24 C112.2 24.4 111.4 25.2 111 28 C110.6 25.2 109.8 24.4 107 24 C109.8 23.6 110.6 22.8 111 20 Z"
          fill="currentColor"
          fillOpacity="0.4"
        />
        <circle cx="110" cy="96" r="1.8" fill="currentColor" fillOpacity="0.32" />
      </svg>
    );
  }

  if (kind === 'sparkles') {
    const auraId = `lk-sp-aura-${uid}`;
    const moonId = `lk-sp-moon-${uid}`;
    const starId = `lk-sp-star-${uid}`;

    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        aria-hidden="true"
        className={`text-ink ${className}`}
      >
        <defs>
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={moonId} x1="20%" y1="10%" x2="80%" y2="90%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={starId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        <circle cx="64" cy="64" r="52" fill={`url(#${auraId})`} />

        {/* Delicate crescent moon */}
        <path
          d="M57 22 C37 25 22 42 22 63 C22 86 41 104 64 104 C79 104 92 96 99 84 C91 88 82 90 73 88 C53 84 40 65 44 45 C46 35 51 27 57 22 Z"
          fill={`url(#${moonId})`}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeOpacity="0.72"
          strokeLinejoin="round"
        />

        {/* Hero four-point star */}
        <path
          d="M84 26 C85.5 43 90 48 107 49.5 C90 51 85.5 56 84 73 C82.5 56 78 51 61 49.5 C78 48 82.5 43 84 26 Z"
          fill={`url(#${starId})`}
          stroke="currentColor"
          strokeWidth="1.45"
          strokeOpacity="0.85"
          strokeLinejoin="round"
        />

        {/* Secondary stars */}
        <path
          d="M104 72 C104.6 76 106 77.4 110 78 C106 78.6 104.6 80 104 84 C103.4 80 102 78.6 98 78 C102 77.4 103.4 76 104 72 Z"
          fill="currentColor"
          fillOpacity="0.5"
        />
        <circle cx="66" cy="24" r="1.8" fill="currentColor" fillOpacity="0.4" />
        <circle cx="32" cy="98" r="1.6" fill="currentColor" fillOpacity="0.3" />
      </svg>
    );
  }

  if (kind === 'cat-quill') {
    const auraId = `lk-cq-aura-${uid}`;
    const featherId = `lk-cq-feather-${uid}`;
    const inkId = `lk-cq-ink-${uid}`;

    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        aria-hidden="true"
        className={`text-ink ${className}`}
      >
        <defs>
          <radialGradient id={auraId} cx="52%" cy="54%" r="50%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.11" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={featherId} x1="88%" y1="10%" x2="20%" y2="85%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.26" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={inkId} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.05" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        <circle cx="64" cy="64" r="52" fill={`url(#${auraId})`} />

        {/* Flowing literary quill */}
        <path
          d="M104 18 C82 21 62 36 52 62 C49 69 48 77 46 86 C57 81 69 73 80 62 C94 49 102 34 104 18 Z"
          fill={`url(#${featherId})`}
          stroke="currentColor"
          strokeWidth="1.55"
          strokeOpacity="0.82"
          strokeLinejoin="round"
        />
        <path
          d="M101 21 C80 40 60 64 42 96"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeOpacity="0.85"
          strokeLinecap="round"
        />
        <path
          d="M84 36 L92 31 M73 49 L82 45 M62 63 L70 60"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.4"
          strokeLinecap="round"
        />

        {/* Minimalist cat silhouette curled near the nib */}
        <path
          d="M27 80 L30 71 L36 77 L46 77 L52 71 L55 80 C59 85 59 95 54 101 C50 105 45 107 41 107 C36 107 31 105 28 101 C23 95 23 85 27 80 Z"
          fill={`url(#${inkId})`}
          stroke="currentColor"
          strokeWidth="1.55"
          strokeOpacity="0.8"
          strokeLinejoin="round"
        />
        <path
          d="M35 89 Q37 87 39 89 M43 89 Q45 87 47 89"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.75"
        />
        {/* Flourish line */}
        <path
          d="M55 104 C69 106 83 102 96 95"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeOpacity="0.35"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Default: 'potion'
  const auraId = `lk-po-aura-${uid}`;
  const liquidId = `lk-po-liquid-${uid}`;
  const glassId = `lk-po-glass-${uid}`;

  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={`text-ink ${className}`}
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="56%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.12" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={liquidId} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={glassId} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.12" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="52" fill={`url(#${auraId})`} />

      {/* Cork & collar */}
      <rect
        x="55"
        y="18"
        width="18"
        height="11"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.15"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.8"
      />
      <rect
        x="50"
        y="29"
        width="28"
        height="5"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeOpacity="0.75"
      />

      {/* Round alchemy flask */}
      <path
        d="M55 34 V46 C40 50 30 63 30 78 C30 96 45 109 64 109 C83 109 98 96 98 78 C98 63 88 50 73 46 V34 Z"
        fill={`url(#${glassId})`}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeOpacity="0.82"
        strokeLinejoin="round"
      />

      {/* Liquid wave inside */}
      <path
        d="M35 74 C45 68 55 77 65 73 C74 69 84 71 93 75 C94 92 81 105 64 105 C47 105 34 92 35 74 Z"
        fill={`url(#${liquidId})`}
      />

      {/* Specular glass arc + bubbles */}
      <path
        d="M42 66 C39 71 38 77 39 83"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeOpacity="0.35"
        strokeLinecap="round"
      />
      <circle cx="55" cy="86" r="3" stroke="currentColor" strokeWidth="1.15" strokeOpacity="0.55" />
      <circle cx="72" cy="82" r="2" fill="currentColor" fillOpacity="0.4" />
      <circle cx="64" cy="58" r="1.7" fill="currentColor" fillOpacity="0.35" />

      {/* Sparkle */}
      <path
        d="M98 28 C98.5 31.4 99.6 32.5 103 33 C99.6 33.5 98.5 34.6 98 38 C97.5 34.6 96.4 33.5 93 33 C96.4 32.5 97.5 31.4 98 28 Z"
        fill="currentColor"
        fillOpacity="0.48"
      />
    </svg>
  );
}
