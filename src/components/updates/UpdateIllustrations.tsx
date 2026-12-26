// Author: EuMuno (@eumuno)

import { useId } from 'react';
import type { AnnouncementIllustrationKey } from '../../data/announcements';

interface UpdateIllustrationProps {
  kind: AnnouncementIllustrationKey;
  className?: string;
}

function Star({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <path
      d="M0-6C.65-2 2-.65 6 0C2 .65.65 2 0 6C-.65 2-2 .65-6 0C-2-.65-.65-2 0-6Z"
      transform={`translate(${x} ${y}) scale(${size / 6})`}
      fill="currentColor"
      stroke="none"
      opacity=".7"
    />
  );
}

export function UpdateIllustration({ kind, className = '' }: UpdateIllustrationProps) {
  const id = useId();
  const haloId = `lk-art-halo-${id}`;
  const washId = `lk-art-wash-${id}`;
  const shadeId = `lk-art-shade-${id}`;
  const wash = `url(#${washId})`;
  const shade = `url(#${shadeId})`;

  return (
    <svg
      viewBox="0 0 160 136"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`lk-update-illustration text-ink ${className}`}
    >
      <defs>
        <radialGradient id={haloId}>
          <stop stopColor="currentColor" stopOpacity=".14" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={washId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="currentColor" stopOpacity=".16" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
        </linearGradient>
        <linearGradient id={shadeId} x1="1" y1="1" x2="0" y2="0">
          <stop stopColor="currentColor" stopOpacity=".31" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".07" />
        </linearGradient>
      </defs>

      <ellipse cx="80" cy="68" rx="69" ry="63" fill={`url(#${haloId})`} />
      <g className="lk-update-orbit" stroke="currentColor" strokeWidth=".7" opacity=".24">
        <circle cx="80" cy="68" r="59" strokeDasharray="1 4" />
        <path d="M12 68h8m120 0h8M80 2v5m0 122v5" />
      </g>

      <g stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'd20' && (
          <>
            {/* Face-on projection of a regular icosahedron. The inner
                circumradius is the outer radius divided by the golden ratio. */}
            <path d="M80 17 123.3 42 123.3 92 80 117 36.7 92 36.7 42Z" fill={wash} stroke="none" />
            <path d="M80 17 123.3 42 80 36.1ZM123.3 42 123.3 92 106.76 82.45ZM80 36.1 123.3 42 106.76 82.45ZM106.76 82.45 123.3 92 80 117ZM53.24 82.45 106.76 82.45 80 117ZM53.24 82.45 80 117 36.7 92Z" fill={shade} stroke="none" />
            <path d="M80 17 123.3 42 123.3 92 80 117 36.7 92 36.7 42Z" />
            <path d="M80 36.1 106.76 82.45H53.24ZM80 36.1V17M36.7 42 80 36.1 123.3 42 106.76 82.45 123.3 92M106.76 82.45 80 117 53.24 82.45 36.7 92M53.24 82.45 36.7 42" strokeWidth="1.2" />
            <text x="80" y="68" textAnchor="middle" dominantBaseline="central" fill="currentColor" stroke="none" fontFamily="var(--font-serif)" fontSize="24" fontWeight="600">20</text>
            <Star x={24} y={35} size={6} />
            <Star x={132} y={22} size={5} />
            <Star x={136} y={103} size={4} />
          </>
        )}

        {kind === 'sparkles' && (
          <>
            <path d="M72 26a43 43 0 1 0 45 65A39 39 0 0 1 72 26Z" fill={wash} />
            <path d="M46 57a35 35 0 0 0 39 51" strokeWidth="1" opacity=".65" />
            <path d="M72 26a43 43 0 0 0 45 65 39 39 0 0 1-33 20 48 48 0 0 1-12-85Z" fill={shade} stroke="none" opacity=".65" />
            <path d="M103 25c1.8 16 7 21.2 23 23-16 1.8-21.2 7-23 23-1.8-16-7-21.2-23-23 16-1.8 21.2-7 23-23Z" fill={shade} />
            <path d="M103 36v24M91 48h24" strokeWidth=".8" opacity=".65" />
            <Star x={76} y={74} size={5} />
            <Star x={132} y={71} size={5} />
            <Star x={31} y={33} size={4} />
          </>
        )}

        {kind === 'cat-quill' && (
          <>
            <path d="M32 82 35 48q1-3 4-1l15 13a36 36 0 0 1 19 0l15-13q3-2 4 1l3 34c0 15-13 24-32 24S32 97 32 82Z" fill={wash} />
            <path d="m41 57 9 9-10 7Zm45 0-9 9 10 7Z" fill={shade} strokeWidth="1" />
            <path d="M44 81q4-4 8 0m23 0q4-4 8 0m-23 5h7l-3.5 3Zm3.5 3q-3 5-7 3m7-3q3 5 7 3M29 86l14 2m-12 7 13-3m40-4 13-2m-13 6 12 3" strokeWidth="1.15" />
            <path d="M96 91c-5-16 0-36 10-48 8-9 18-14 29-16-2 14-6 24-14 34l-8 2 4 4c-5 7-13 16-21 24Z" fill={shade} />
            <path d="M89 109c10-26 23-50 40-73M104 77l-2-13m10 1 12-8m-7-2v-9" strokeWidth="1.1" />
            <Star x={30} y={34} size={5} />
            <Star x={86} y={29} size={4} />
            <Star x={127} y={93} size={5} />
          </>
        )}

        {kind === 'potion' && (
          <>
            <path d="M67 47v13c0 4-4 6-10 10-11 7-17 15-17 26 0 13 10 19 40 19s40-6 40-19c0-11-6-19-17-26-6-4-10-6-10-10V47Z" fill={wash} />
            <path d="M42 87c12-9 22-8 38-2 15 5 26 5 37-1a28 28 0 0 1 3 12c0 13-10 19-40 19s-40-6-40-19c0-3 .7-6 2-9Z" fill={shade} />
            <path d="M58 78c-5 4-8 8-9 13m4 12c4 3 9 4 15 5" strokeWidth="1" opacity=".75" />
            <path d="m70 40-2-12q12-3 24 0l-2 12" fill={shade} />
            <rect x="63" y="39" width="34" height="9" rx="3" fill="var(--color-surface)" />
            <path d="m80 90 8 8-8 8-8-8Z" fill={wash} strokeWidth="1.2" />
            <circle cx="89" cy="72" r="2.5" strokeWidth="1" />
            <circle cx="77" cy="64" r="1.5" fill="currentColor" stroke="none" />
            <Star x={43} y={57} size={6} />
            <Star x={114} y={42} size={5} />
            <Star x={129} y={67} size={4} />
          </>
        )}
      </g>
    </svg>
  );
}
