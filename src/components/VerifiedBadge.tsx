import React from 'react';

interface VerifiedBadgeProps {
  variant: 'blue' | 'red-animated';
  size?: number;
  showText?: boolean;
}

/**
 * Blue Verify: Special verified Designer seal.
 * Red Animated Verify: Official Admin seal with GPU-composited pulse ring.
 */
export function VerifiedBadge({
  variant,
  size = 16,
  showText = false,
}: VerifiedBadgeProps) {
  if (variant === 'red-animated') {
    return (
      <span
        className="inline-flex items-center gap-1 shrink-0 align-middle"
        title="Verified Admin"
        aria-label="Verified Admin"
      >
        <span
          style={{ width: size, height: size }}
          className="relative inline-flex items-center justify-center shrink-0"
        >
          <span
            aria-hidden="true"
            className="admin-verify-ring absolute inset-0 rounded-full bg-[#EF4444]/45 pointer-events-none"
          />
          <svg
            viewBox="0 0 24 24"
            className="relative w-full h-full drop-shadow-[0_1px_2px_rgba(220,38,38,0.35)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M12 2L14.65 3.65L17.75 3.4L19.1 6.2L21.8 7.75L21.35 10.85L22.8 13.6L20.6 15.8L20.5 18.9L17.65 20.05L15.95 22.65L12.95 21.95L10.1 23.1L8.05 20.75L5 20.3L4.45 17.25L1.95 15.4L3 12.45L1.85 9.6L4.2 7.55L4.65 4.5L7.7 3.95L9.55 1.45L12 2Z"
              fill="url(#plifify-red-verify)"
            />
            <path
              d="M8.6 12.3L10.95 14.65L15.7 9.7"
              stroke="#FFFFFF"
              strokeWidth="2.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <defs>
              <linearGradient
                id="plifify-red-verify"
                x1="2"
                y1="2"
                x2="22"
                y2="22"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#EF4444" />
                <stop offset="1" stopColor="#B91C1C" />
              </linearGradient>
            </defs>
          </svg>
        </span>
        {showText && (
          <span className="text-[11px] font-bold text-[#DC2626] whitespace-nowrap">
            Admin
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 shrink-0 align-middle"
      title="Verified Designer"
      aria-label="Verified Designer"
    >
      <svg
        style={{ width: size, height: size }}
        viewBox="0 0 24 24"
        className="shrink-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M12 2L14.65 3.65L17.75 3.4L19.1 6.2L21.8 7.75L21.35 10.85L22.8 13.6L20.6 15.8L20.5 18.9L17.65 20.05L15.95 22.65L12.95 21.95L10.1 23.1L8.05 20.75L5 20.3L4.45 17.25L1.95 15.4L3 12.45L1.85 9.6L4.2 7.55L4.65 4.5L7.7 3.95L9.55 1.45L12 2Z"
          fill="#2563EB"
        />
        <path
          d="M8.6 12.3L10.95 14.65L15.7 9.7"
          stroke="#FFFFFF"
          strokeWidth="2.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <span className="text-[11px] font-bold text-[#2563EB] whitespace-nowrap">
          Verified
        </span>
      )}
    </span>
  );
}
