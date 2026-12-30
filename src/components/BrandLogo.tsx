import { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Logo vectoriel Concept A — « Le Cube & le Passage vers Demain »
 * Palette : encre (#18181B) et bleu roi (#1D4ED8) avec silhouette humaine en espace négatif.
 */
export function BrandLogo({ size = 32, className }: BrandLogoProps) {
  const maskId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="#fff" />
          <path d="M7 17.5 L20.6 25.4" stroke="#000" strokeWidth="2.2" strokeLinecap="butt" />
          <path d="M20.6 25.4 L20.6 55" stroke="#000" strokeWidth="2.2" strokeLinecap="butt" />
          <path d="M20.6 25.4 L44 11.8" stroke="#000" strokeWidth="2.2" strokeLinecap="butt" />
          <path d="M44 11.8 L44 41.2" stroke="#000" strokeWidth="2.2" strokeLinecap="butt" />
          <circle cx="32.2" cy="24.6" r="4" fill="#000" />
          <path
            d="M27.6 30.8 C29.4 29.5 32.8 29.5 34.4 30.8 L38.6 34.8 L42.6 36.8 L41.2 40.2 L35.8 37.8 L33.6 35.6 L33.6 41.6 L39.8 49.6 L42.4 58.6 L37.6 59.8 L35.2 51.6 L31.2 46.2 L28.4 51.4 L24.8 59.4 L20.2 57.6 L24.2 49.2 L28.2 42 L28.2 35.8 L24.6 38.6 L23 44.6 L19.4 43.8 L21.4 36.2 Z"
            fill="#000"
          />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        <polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" fill="#18181B" />
        <polygon points="32,3 44,10 20.6,23.6 7,15.8 7,17.5 20.6,25.4 44,11.8 44,9.8" fill="#1D4ED8" />
        <polygon points="20.6,25.4 44,11.8 44,41.2 20.6,54.8" fill="#1D4ED8" />
      </g>
    </svg>
  );
}
