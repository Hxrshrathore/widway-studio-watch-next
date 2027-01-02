import React, { useId } from 'react';

export interface BrandLogoProps {
  /** Pixel width/height (square viewBox). */
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Official circular W emblem for Hxrshrathore / next-depwatcher.
 * Uses `currentColor` so it adapts cleanly across light and ash-black dark themes.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 24,
  className = '',
  title = 'Circular W logo',
}) => {
  const titleId = useId();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="100 100 1400 1400"
      width={size}
      height={size}
      role="img"
      aria-labelledby={titleId}
      className={`shrink-0 ${className}`}
    >
      <title id={titleId}>{title}</title>
      <g fill="none" stroke="currentColor">
        <circle cx="800" cy="800" r="671" strokeWidth="53" />
        <g strokeWidth="24">
          <path d="M409 349 A597 597 0 0 1 1191 349 M1251 409 A597 597 0 0 1 1251 1191 M1191 1251 A597 597 0 0 1 409 1251 M349 1191 A597 597 0 0 1 349 409" />
          <path d="M429 488 A485 485 0 0 1 1171 488 M1266 665 A485 485 0 1 1 334 665" />
        </g>
      </g>
      <g fill="currentColor">
        <path d="M468 668 A357 357 0 0 1 1132 668 L1118 703 A333 333 0 0 0 482 703 Z" />
        <path d="M948 1125 A357 357 0 0 1 652 1125 L662 1103 A333 333 0 0 0 938 1103 Z" />
        <path d="M619 923 A219 219 0 1 1 981 923 L965 904 A195 195 0 1 0 635 904 Z" />
        <path d="M897 996 A219 219 0 0 1 703 996 L720 978 A195 195 0 0 0 880 978 Z" />
      </g>
      <g fill="currentColor">
        <path d="M788 202 H812 V697 H788 Z M788 903 H812 V1398 H788 Z" />
        <path d="M202 788 H397 L405 812 H202 Z M514 788 H697 V812 H523 Z M903 788 H1086 L1077 812 H903 Z M1203 788 H1398 V812 H1195 Z" />
        <path d="M327 344 L344 327 L394 377 L377 394 Z M1273 344 L1256 327 L1206 377 L1223 394 Z M327 1256 L344 1273 L394 1223 L377 1206 Z M1273 1256 L1256 1273 L1206 1223 L1223 1206 Z" />
      </g>
      <g fill="currentColor">
        <path
          d="M373 571 L566 1069 L800 800 L1034 1069 L1227 571"
          fill="none"
          stroke="currentColor"
          strokeWidth="49"
          strokeLinejoin="round"
        />
        <circle cx="373" cy="571" r="72" />
        <circle cx="566" cy="1069" r="72" />
        <circle cx="800" cy="800" r="72" />
        <circle cx="1034" cy="1069" r="72" />
        <circle cx="1227" cy="571" r="72" />
      </g>
    </svg>
  );
};
