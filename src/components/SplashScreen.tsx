import React from 'react';
import { PlififyLogo } from './BrandMark';

export function SplashScreen() {
  return (
    <div
      className="flex-1 bg-white flex flex-col items-center justify-center px-6 select-none"
      aria-label="Loading Plifify"
    >
      <div className="flex flex-col items-center animate-fade-in">
        <PlififyLogo size={72} />
        <h1 className="mt-5 text-xl font-bold tracking-tight text-[#0F172A]">
          Welcome to Plifify
        </h1>
        <div className="mt-5 flex items-center justify-center" role="status" aria-label="Loading">
          <div className="w-6 h-6 rounded-full border-[2.5px] border-[#EFF6FF] border-t-[#2563EB] animate-spin" />
        </div>
      </div>
    </div>
  );
}
