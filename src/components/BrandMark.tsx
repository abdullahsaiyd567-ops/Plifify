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
  const [imgFailed, setImgFailed] = React.useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full flex items-center justify-center shrink-0 overflow-hidden"
      aria-hidden="true"
    >
      {!imgFailed ? (
        <img
          src="/assets/aistudio/image_ca9fe7bd.png"
          alt="PixelLab"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <div className="w-full h-full rounded-full bg-[#3498DB] flex items-center justify-center">
          <svg
            viewBox="0 0 28 28"
            className="w-[68%] h-[68%]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M9 22V6.5H15.5C18.5 6.5 20.5 8.4 20.5 11.2C20.5 14 18.5 15.9 15.5 15.9H11.5V22H9Z"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
