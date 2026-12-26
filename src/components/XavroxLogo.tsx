import { useId } from 'react';

interface XavroxLogoProps {
  size?: number | string;
  width?: number | string;
  height?: number | string;
  className?: string;
  alt?: string;
}

/**
 * Exact requested X logo SVG with background rect, exact path, and 4s shine sweep overlay.
 */
export function XavroxLogo({
  size,
  width,
  height,
  className = '',
  alt = 'XAVROX AI CHAT logo',
}: XavroxLogoProps) {
  const gradId = useId().replace(/:/g, '');
  const w = width ?? size ?? 38;
  const h = height ?? size ?? 38;

  return (
    <div
      style={{
        width: typeof w === 'number' ? `${w}px` : w,
        height: typeof h === 'number' ? `${h}px` : h,
      }}
      role="img"
      aria-label={alt}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id={`xavroxBg-${gradId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#050505" />
            <stop offset="1" stopColor="#064e4a" />
          </linearGradient>
          <linearGradient id={`xavroxX-${gradId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.45" stopColor="#5eead4" />
            <stop offset="1" stopColor="#0d9488" />
          </linearGradient>
          <linearGradient id={`shine-${gradId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect
          x="4"
          y="4"
          width="112"
          height="112"
          rx="28"
          fill={`url(#xavroxBg-${gradId})`}
        />
        <path
          d="M26 22 H45 L62 45 L79 22 H97 L73 57 L102 100 H81 L62 73 L43 100 H24 L51 57 Z"
          fill={`url(#xavroxX-${gradId})`}
        />

        {/* Animated Light Shine Sweep across the X every 4 seconds */}
        <rect
          x="-60"
          y="0"
          width="50"
          height="120"
          fill={`url(#shine-${gradId})`}
          className="animate-xavrox-shine"
          transform="skewX(-25)"
        />
      </svg>
    </div>
  );
}
