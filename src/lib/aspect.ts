import type { AspectConfig, AspectMode } from '../types/models';

export interface AspectPreset {
  mode: Exclude<AspectMode, 'custom'>;
  width: number;
  height: number;
  label: string;
  shortLabel: string;
}

export const ASPECT_PRESETS: AspectPreset[] = [
  { mode: '300x300', width: 300, height: 300, label: '300×300 (1:1)', shortLabel: '300×300' },
  { mode: '1:1', width: 1, height: 1, label: '1:1 Square', shortLabel: '1:1' },
  { mode: '16:9', width: 16, height: 9, label: '16:9 Widescreen', shortLabel: '16:9' },
  { mode: '9:16', width: 9, height: 16, label: '9:16 Story', shortLabel: '9:16' },
  { mode: '4:5', width: 4, height: 5, label: '4:5 Portrait', shortLabel: '4:5' },
  { mode: '3:4', width: 3, height: 4, label: '3:4 Classic', shortLabel: '3:4' },
  { mode: '4:3', width: 4, height: 3, label: '4:3 Standard', shortLabel: '4:3' },
];

export const DEFAULT_ASPECT: AspectConfig = {
  mode: '1:1',
  width: 1,
  height: 1,
  label: '1:1 Square',
};

export function createPresetAspect(mode: Exclude<AspectMode, 'custom'>): AspectConfig {
  const found = ASPECT_PRESETS.find((preset) => preset.mode === mode);
  if (!found) return DEFAULT_ASPECT;
  return {
    mode: found.mode,
    width: found.width,
    height: found.height,
    label: found.label,
  };
}

export function createCustomAspect(width: number, height: number): AspectConfig {
  const safeW = Math.max(1, Math.min(10000, Math.round(width)));
  const safeH = Math.max(1, Math.min(10000, Math.round(height)));
  return {
    mode: 'custom',
    width: safeW,
    height: safeH,
    label: `${safeW}×${safeH}`,
  };
}

export function normalizeAspect(aspect?: Partial<AspectConfig> | null): AspectConfig {
  if (!aspect) return DEFAULT_ASPECT;
  const w = Number(aspect.width);
  const h = Number(aspect.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || w > 10000 || h < 1 || h > 10000) {
    return DEFAULT_ASPECT;
  }
  const mode = (aspect.mode as AspectMode) || '1:1';
  const label = typeof aspect.label === 'string' && aspect.label.trim()
    ? aspect.label.trim().slice(0, 40)
    : `${Math.round(w)}×${Math.round(h)}`;
  return {
    mode,
    width: Math.round(w),
    height: Math.round(h),
    label,
  };
}

export function isValidCustomDimension(value: string): boolean {
  if (!/^\d+$/.test(value.trim())) return false;
  const num = Number(value.trim());
  return Number.isInteger(num) && num >= 1 && num <= 10000;
}

export function isValidHttpsUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
