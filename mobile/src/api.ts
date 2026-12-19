import AsyncStorage from '@react-native-async-storage/async-storage';

/** Set EXPO_PUBLIC_API_URL in mobile/.env (e.g. http://192.168.1.10:3000 when testing on a phone). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

// Release builds must talk to the server over HTTPS, or login tokens travel in clear text
if (!__DEV__ && !API_URL.startsWith('https://')) {
  throw new Error('EXPO_PUBLIC_API_URL must use https:// in production builds');
}

let token: string | null = null;
export const setToken = (t: string | null) => {
  token = t;
};

export type Localized = { ar?: string; fr?: string; en?: string };
export type GeoPoint = { type: 'Point'; coordinates: [number, number] };
export type List<T> = { items: T[]; total?: number; offline?: boolean };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const CACHE = 'cache:';
// Personal data (trips, bookings, profile) is never written to the offline cache
const PRIVATE = /^\/api\/(auth|trips|bookings|reports|passport)/;

/**
 * GET requests are cached on the device so the guide keeps working in the desert
 * without network: if the request fails, the last saved copy is returned with `offline: true`.
 */
export async function get<T>(path: string): Promise<T & { offline?: boolean }> {
  try {
    const res = await fetch(API_URL + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const data = await res.json();
    if (!res.ok) throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`);
    if (!PRIVATE.test(path)) AsyncStorage.setItem(CACHE + path, JSON.stringify(data)).catch(() => {});
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const cached = PRIVATE.test(path) ? null : await AsyncStorage.getItem(CACHE + path);
    if (cached) return { ...JSON.parse(cached), offline: true };
    throw new ApiError(0, 'offline');
  }
}

export async function send<T>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`);
  return data;
}

/** Fire-and-forget anonymous analytics for the ministry statistics. */
export function track(ev: { type: 'view' | 'search'; targetType?: string; targetId?: string; query?: string; language?: string; nationality?: string }) {
  send('/api/analytics', 'POST', ev).catch(() => {});
}

/** Download the main content once so it is available offline (call on app start / Wi-Fi). */
export async function prefetchOfflinePack() {
  const paths = [
    '/api/places?limit=200',
    '/api/events?limit=200',
    '/api/experiences',
    '/api/itineraries',
    '/api/info',
    '/api/roads',
    '/api/alerts',
    '/api/services?limit=200',
  ];
  await Promise.allSettled(paths.map((p) => get(p)));
}
