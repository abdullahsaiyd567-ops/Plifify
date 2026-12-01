import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { normalizeAspect } from '../lib/aspect';
import type { AspectConfig } from '../types/models';

interface RatioImageProps {
  src: string;
  alt: string;
  aspect?: Partial<AspectConfig> | null;
  className?: string;
  surfaceClassName?: string;
}

export function RatioImage({
  src,
  alt,
  aspect,
  className = '',
  surfaceClassName = 'bg-[#F7F9FC]',
}: RatioImageProps) {
  const safeAspect = normalizeAspect(aspect);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setErrored(!src);
  }, [src]);

  return (
    <div
      style={{ aspectRatio: `${safeAspect.width} / ${safeAspect.height}` }}
      className={`relative w-full overflow-hidden flex items-center justify-center ${surfaceClassName} ${className}`}
    >
      {!loaded && !errored && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#EEF2F7] via-[#F7F9FC] to-[#E5EAF2] animate-pulse"
        />
      )}

      {errored ? (
        <div className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-[#64748B]">
          <div className="w-9 h-9 rounded-xl bg-white/80 border border-[#E5EAF2] flex items-center justify-center">
            <ImageOff className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-medium leading-tight max-w-[140px] truncate">
            Preview unavailable
          </span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(true);
            setErrored(true);
          }}
          className={`w-full h-full object-contain transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
