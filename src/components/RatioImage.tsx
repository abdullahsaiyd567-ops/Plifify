import React, { useEffect, useRef, useState } from 'react';
import { ImageOff, RefreshCw } from 'lucide-react';
import { normalizeAspect } from '../lib/aspect';
import type { AspectConfig } from '../types/models';

interface RatioImageProps {
  src: string;
  alt: string;
  aspect?: Partial<AspectConfig> | null;
  className?: string;
  surfaceClassName?: string;
  priority?: boolean;
}

const IMAGE_TIMEOUT_MS = 15000;
const loadedImageCache = new Set<string>();

export function RatioImage({
  src,
  alt,
  aspect,
  className = '',
  surfaceClassName = 'bg-[#F7F9FC]',
  priority = false,
}: RatioImageProps) {
  const safeAspect = normalizeAspect(aspect);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [loaded, setLoaded] = useState(() => Boolean(src && loadedImageCache.has(src)));
  const [errored, setErrored] = useState(() => !src);

  useEffect(() => {
    if (!src) {
      setLoaded(false);
      setErrored(true);
      return;
    }

    setErrored(false);

    if (loadedImageCache.has(src)) {
      setLoaded(true);
      return;
    }

    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      loadedImageCache.add(src);
      setLoaded(true);
      return;
    }

    setLoaded(false);

    const timer = window.setTimeout(() => {
      setLoaded((prevLoaded) => {
        if (!prevLoaded && !loadedImageCache.has(src)) {
          setErrored(true);
          return true;
        }
        return prevLoaded;
      });
    }, IMAGE_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, [src, retryCount]);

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
          {src && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                loadedImageCache.delete(src);
                setRetryCount((n) => n + 1);
              }}
              className="mt-0.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#E5EAF2] text-[10px] font-semibold text-[#2563EB] hover:bg-[#EFF6FF]"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      ) : (
        <img
          ref={imgRef}
          key={retryCount > 0 ? `${src}-${retryCount}` : src}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          onLoad={() => {
            if (src) loadedImageCache.add(src);
            setLoaded(true);
            setErrored(false);
          }}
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
