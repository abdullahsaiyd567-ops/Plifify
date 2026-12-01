import React from 'react';

export function PlififyLogo({ size = 36 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-xl bg-[#2563EB] flex items-center justify-center shadow-sm shadow-[#2563EB]/25 shrink-0"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        className="w-[62%] h-[62%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M11 28V9.5C11 8.67 11.67 8 12.5 8H20C24.14 8 27 10.69 27 14.5C27 18.31 24.14 21 20 21H15.5V28H11Z"
          fill="#FFFFFF"
        />
        <circle cx="19.8" cy="14.5" r="2.7" fill="#2563EB" />
      </svg>
    </div>
  );
}

export function PixelLabBadgeLogo({ size = 28 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-lg bg-[#1D4ED8] flex items-center justify-center shrink-0 shadow-xs"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 28 28"
        className="w-[70%] h-[70%]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M8.5 22.5V6.5C8.5 5.95 8.95 5.5 9.5 5.5H15.5C18.81 5.5 21 7.6 21 10.75C21 13.9 18.81 16 15.5 16H12V22.5H8.5Z"
          fill="#FFFFFF"
        />
        <path
          d="M15.2 9.2L17.4 10.75L15.2 12.3H12V9.2H15.2Z"
          fill="#93C5FD"
        />
      </svg>
    </div>
  );
}
