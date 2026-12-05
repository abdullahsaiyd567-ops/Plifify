const DEVICE_ID_STORAGE_KEY = 'plifify_device_id';
const LOCAL_COUNTED_FILES_KEY = 'plifify_counted_files_v1';
const IP_CACHE_TTL_MS = 5 * 60 * 1000;

let cachedPublicIp: string | null = null;
let cachedPublicIpAt = 0;
let inFlightIpPromise: Promise<string | null> | null = null;

function generateRandomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '');
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Fallback below
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Returns a persistent browser/device ID stored in localStorage (with sessionStorage fallback).
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') {
    return 'ssr-device';
  }

  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,80}$/.test(existing)) {
      return existing;
    }
    const created = generateRandomId();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    try {
      const sessionExisting = window.sessionStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (sessionExisting && /^[a-zA-Z0-9_-]{12,80}$/.test(sessionExisting)) {
        return sessionExisting;
      }
      const created = generateRandomId();
      window.sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
      return created;
    } catch {
      return 'ephemeral-device';
    }
  }
}

/**
 * Builds a deterministic fingerprint string from stable device/browser traits
 * so clearing localStorage or using Incognito on the same browser/device still matches.
 */
export function getBrowserFingerprint(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'ssr-fp';
  }

  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }

  const screenWidth = typeof screen !== 'undefined' ? screen.width : 0;
  const screenHeight = typeof screen !== 'undefined' ? screen.height : 0;
  const colorDepth = typeof screen !== 'undefined' ? screen.colorDepth : 0;
  const dpr = typeof window.devicePixelRatio === 'number' ? window.devicePixelRatio : 1;
  const hw = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 0;
  const touch = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;
  const navWithPlatform = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = navWithPlatform.userAgentData?.platform || navigator.platform || '';

  return [
    navigator.userAgent || '',
    platform,
    navigator.language || '',
    tz,
    `${screenWidth}x${screenHeight}x${colorDepth}@${dpr}`,
    `hw:${hw}`,
    `tp:${touch}`,
  ].join('|');
}

// Pure-JS SHA-256 fallback in case WebCrypto subtle is unavailable in a non-secure origin.
function sha256FallbackHex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const bitLen = bytes.length * 8;
  const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + k[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return h.map((word) => word.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const encoded = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Use pure-JS fallback below
  }
  return sha256FallbackHex(input);
}

async function fetchIpFromEndpoint(url: string, timeoutMs: number): Promise<string | null> {
  if (typeof fetch === 'undefined') return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ip?: unknown };
    const rawIp = typeof data?.ip === 'string' ? data.ip.trim().toLowerCase() : '';
    if (!rawIp || !/^[0-9a-f:.]{3,64}$/.test(rawIp)) {
      return null;
    }
    return rawIp;
  } catch {
    return null;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

/**
 * Fetches and caches the client's public IP address with a short timeout so
 * repeat downloads from the same IP are blocked even across devices/browsers.
 * Returns null gracefully if offline or blocked by an ad-blocker.
 */
export async function getPublicIpAddress(): Promise<string | null> {
  const now = Date.now();
  if (cachedPublicIp && now - cachedPublicIpAt < IP_CACHE_TTL_MS) {
    return cachedPublicIp;
  }

  if (inFlightIpPromise) {
    return inFlightIpPromise;
  }

  inFlightIpPromise = (async () => {
    const primary = await fetchIpFromEndpoint('https://api64.ipify.org?format=json', 1800);
    const resolved = primary || (await fetchIpFromEndpoint('https://api.ipify.org?format=json', 1400));
    if (resolved) {
      cachedPublicIp = resolved;
      cachedPublicIpAt = Date.now();
    }
    return resolved;
  })().finally(() => {
    inFlightIpPromise = null;
  });

  return inFlightIpPromise;
}

export function prefetchPublicIp(): void {
  void getPublicIpAddress();
}

export function hasDeviceDownloadedLocally(fileId: string): boolean {
  if (typeof window === 'undefined' || !fileId) return false;
  try {
    const raw = window.localStorage.getItem(LOCAL_COUNTED_FILES_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, number>;
    return Boolean(parsed && typeof parsed === 'object' && parsed[fileId]);
  } catch {
    return false;
  }
}

export function markDeviceDownloadedLocally(fileId: string): void {
  if (typeof window === 'undefined' || !fileId) return;
  try {
    const raw = window.localStorage.getItem(LOCAL_COUNTED_FILES_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const next: Record<string, number> =
      parsed && typeof parsed === 'object' ? { ...parsed } : {};
    next[fileId] = Date.now();
    // Keep storage bounded to recent 500 file IDs
    const keys = Object.keys(next);
    if (keys.length > 500) {
      keys
        .sort((a, b) => (next[a] ?? 0) - (next[b] ?? 0))
        .slice(0, keys.length - 500)
        .forEach((oldKey) => {
          delete next[oldKey];
        });
    }
    window.localStorage.setItem(LOCAL_COUNTED_FILES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export interface FileDownloadLocks {
  deviceLockId: string;
  fingerprintLockId: string;
  ipLockId: string | null;
}

/**
 * Generates opaque SHA-256 lock IDs (never storing raw IPs or device fingerprints)
 * for `/files/{fileId}/downloadLocks/{lockId}`.
 */
export async function buildFileDownloadLockIds(fileId: string): Promise<FileDownloadLocks> {
  const deviceId = getOrCreateDeviceId();
  const fingerprint = getBrowserFingerprint();
  const ip = await getPublicIpAddress();

  const [devHash, fpHash, ipHash] = await Promise.all([
    sha256Hex(`dev|${fileId}|${deviceId}`),
    sha256Hex(`fp|${fileId}|${fingerprint}`),
    ip ? sha256Hex(`ip|${fileId}|${ip}`) : Promise.resolve(null),
  ]);

  return {
    deviceLockId: `dev_${devHash.slice(0, 40)}`,
    fingerprintLockId: `fp_${fpHash.slice(0, 40)}`,
    ipLockId: ipHash ? `ip_${ipHash.slice(0, 40)}` : null,
  };
}
