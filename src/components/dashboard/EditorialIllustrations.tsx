// Author: EuMuno (@eumuno)

/**
 * Subtle monochrome celestial & literary artwork for the Dashboard hero banner.
 * Adapts smoothly to both Dark and Light modes.
 */
export function DashboardHeroArtwork() {
  return (
    <div
      className="lk-hero-art pointer-events-none relative h-40 w-full select-none overflow-hidden rounded-2xl sm:h-48 md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-[48%] md:rounded-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 384 160"
        fill="none"
        className="h-full w-full"
        preserveAspectRatio="xMaxYMax slice"
      >
        <rect
          width="384"
          height="160"
          fill="#151515"
        />
        {/* Soft moonlit clouds */}
        <path
          d="M0 108C34 86 68 94 102 72C136 50 166 56 204 42C242 28 286 38 384 22V160H0V108Z"
          fill="#262626"
        />
        <path
          d="M0 132C46 116 96 122 148 104C198 86 248 96 312 82C344 75 366 78 384 74V160H0V132Z"
          fill="#2F2F2F"
          fillOpacity="0.6"
        />
        {/* Crescent moon */}
        <path
          d="M72 34C61.5 34 53 42.5 53 53C53 63.5 61.5 72 72 72C77.2 72 81.9 69.9 85.4 66.5C82.7 67.6 79.8 68.2 76.7 68.2C66.8 68.2 58.8 60.2 58.8 50.3C58.8 43.3 62.8 37.3 68.6 34.4C69.7 34.1 70.8 34 72 34Z"
          fill="#E5E5E5"
          fillOpacity="0.88"
        />
        {/* Four-point celestial stars */}
        <path
          d="M124 28L126.2 33.8L132 36L126.2 38.2L124 44L121.8 38.2L116 36L121.8 33.8L124 28Z"
          fill="#F2F2F2"
          fillOpacity="0.85"
        />
        <path
          d="M276 24L277.6 28.4L282 30L277.6 31.6L276 36L274.4 31.6L270 30L274.4 28.4L276 24Z"
          fill="#BDBDBD"
          fillOpacity="0.8"
        />
        <path
          d="M342 46L343.3 49.7L347 51L343.3 52.3L342 56L340.7 52.3L337 51L340.7 49.7L342 46Z"
          fill="#E5E5E5"
          fillOpacity="0.7"
        />
        <circle cx="38" cy="42" r="1.5" fill="#BDBDBD" />
        <circle cx="98" cy="64" r="1.2" fill="#777777" />
        <circle cx="298" cy="54" r="1.4" fill="#BDBDBD" />
        <circle cx="322" cy="26" r="1.1" fill="#777777" />

        {/* Stylized stack of books on the right */}
        <g opacity="0.9">
          <rect
            x="292"
            y="124"
            width="76"
            height="16"
            rx="3"
            fill="#333333"
            stroke="#595959"
            strokeWidth="1.2"
          />
          <line x1="302" y1="124" x2="302" y2="140" stroke="#777777" strokeWidth="1" />
          <rect
            x="300"
            y="108"
            width="64"
            height="15"
            rx="3"
            fill="#292929"
            stroke="#666666"
            strokeWidth="1.2"
          />
          <line x1="310" y1="108" x2="310" y2="123" stroke="#8C8C8C" strokeWidth="1" />
          <rect
            x="296"
            y="93"
            width="60"
            height="14"
            rx="3"
            fill="#3A3A3A"
            stroke="#777777"
            strokeWidth="1.2"
          />
          <line x1="305" y1="93" x2="305" y2="107" stroke="#A3A3A3" strokeWidth="1" />
        </g>

        {/* Subtle botanical leaves on the left */}
        <g opacity="0.45" stroke="#BDBDBD" strokeWidth="1.2" fill="none">
          <path d="M22 158C26 134 38 118 56 106" />
          <path d="M36 136C28 128 24 122 24 114C32 116 38 122 40 130" />
          <path d="M44 122C50 116 58 114 66 116C60 124 52 126 44 124" />
        </g>
      </svg>

      {/* Mascot centered gracefully inside the banner */}
      <img
        src="/brand/icon-dark-bg.svg"
        alt=""
        className="absolute bottom-0 left-[42%] h-[88%] w-auto max-w-[60%] -translate-x-1/2 object-contain object-bottom opacity-95 drop-shadow-md"
        draggable={false}
      />
    </div>
  );
}

function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash % 4;
}

interface DocumentCardThumbnailProps {
  seed: string;
}

/**
 * Deterministic monochrome literary illustration used as a subtle left-side
 * thumbnail on Dashboard "Continue reading" cards.
 */
export function DocumentCardThumbnail({ seed }: DocumentCardThumbnailProps) {
  const variant = hashSeed(seed);

  return (
    <div
      className="relative w-20 shrink-0 self-stretch overflow-hidden bg-[#1B1B1B] sm:w-28"
      aria-hidden="true"
    >
      {variant === 0 && (
        <svg viewBox="0 0 96 128" fill="none" className="h-full w-full" preserveAspectRatio="xMidYMax slice">
          <rect width="96" height="128" fill="#1C1C1C" />
          <circle cx="64" cy="34" r="15" fill="#D9D9D9" fillOpacity="0.88" />
          <path
            d="M0 84L26 60L48 76L72 54L96 74V128H0V84Z"
            fill="#2B2B2B"
          />
          <path
            d="M0 102L32 82L64 98L96 86V128H0V102Z"
            fill="#141414"
          />
          <path
            d="M24 24L25.5 28.5L30 30L25.5 31.5L24 36L22.5 31.5L18 30L22.5 28.5L24 24Z"
            fill="#E5E5E5"
          />
          <circle cx="40" cy="44" r="1.2" fill="#9A9A9A" />
          <circle cx="18" cy="52" r="1" fill="#777777" />
        </svg>
      )}

      {variant === 1 && (
        <svg viewBox="0 0 96 128" fill="none" className="h-full w-full" preserveAspectRatio="xMidYMax slice">
          <rect width="96" height="128" fill="#1E1E1E" />
          {/* Hanging stars */}
          <line x1="28" y1="0" x2="28" y2="48" stroke="#666666" strokeWidth="1" />
          <line x1="56" y1="0" x2="56" y2="74" stroke="#666666" strokeWidth="1" />
          <line x1="76" y1="0" x2="76" y2="38" stroke="#666666" strokeWidth="1" />
          <path
            d="M28 42L30.5 49.5L38 52L30.5 54.5L28 62L25.5 54.5L18 52L25.5 49.5L28 42Z"
            fill="#E5E5E5"
          />
          <path
            d="M56 66L58.8 73.2L66 76L58.8 78.8L56 86L53.2 78.8L46 76L53.2 73.2L56 66Z"
            fill="#BDBDBD"
          />
          <path
            d="M76 34L77.6 38.4L82 40L77.6 41.6L76 46L74.4 41.6L70 40L74.4 38.4L76 34Z"
            fill="#D4D4D4"
          />
          <path
            d="M0 106C28 96 64 102 96 92V128H0V106Z"
            fill="#2B2B2B"
          />
        </svg>
      )}

      {variant === 2 && (
        <svg viewBox="0 0 96 128" fill="none" className="h-full w-full" preserveAspectRatio="xMidYMax slice">
          <rect width="96" height="128" fill="#1B1B1B" />
          {/* Cozy mug & book stack */}
          <path
            d="M42 26C40 32 45 35 43 41"
            stroke="#8C8C8C"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M52 22C50 28 55 31 53 38"
            stroke="#8C8C8C"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <rect
            x="28"
            y="48"
            width="36"
            height="32"
            rx="6"
            fill="#2E2E2E"
            stroke="#BDBDBD"
            strokeWidth="1.4"
          />
          <path
            d="M64 55H69C72.5 55 75 57.5 75 61V65C75 68.5 72.5 71 69 71H64"
            stroke="#BDBDBD"
            strokeWidth="1.4"
          />
          <path
            d="M46 58L47.5 62.5L52 64L47.5 65.5L46 70L44.5 65.5L40 64L44.5 62.5L46 58Z"
            fill="#E5E5E5"
          />
          <rect x="16" y="84" width="64" height="14" rx="3" fill="#333333" stroke="#666666" />
          <rect x="12" y="100" width="72" height="15" rx="3" fill="#262626" stroke="#595959" />
        </svg>
      )}

      {variant === 3 && (
        <svg viewBox="0 0 96 128" fill="none" className="h-full w-full" preserveAspectRatio="xMidYMax slice">
          <rect width="96" height="128" fill="#1A1A1A" />
          {/* Open book & constellations */}
          <path
            d="M16 96C26 90 38 90 48 96C58 90 70 90 80 96V70C70 64 58 64 48 70C38 64 26 64 16 70V96Z"
            fill="#292929"
            stroke="#BDBDBD"
            strokeWidth="1.4"
          />
          <line x1="48" y1="70" x2="48" y2="96" stroke="#8C8C8C" strokeWidth="1.2" />
          <path
            d="M48 24L50.8 31.2L58 34L50.8 36.8L48 44L45.2 36.8L38 34L45.2 31.2L48 24Z"
            fill="#F2F2F2"
          />
          <circle cx="26" cy="42" r="1.5" fill="#BDBDBD" />
          <circle cx="72" cy="44" r="1.5" fill="#BDBDBD" />
          <path
            d="M26 42L48 34L72 44"
            stroke="#666666"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />
        </svg>
      )}
    </div>
  );
}
