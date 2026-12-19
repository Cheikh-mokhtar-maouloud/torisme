import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';
import type { GeoPoint } from './api';

export const openDirections = (p?: GeoPoint) => {
  if (!p) return;
  const [lng, lat] = p.coordinates;
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
};

export const openWhatsApp = (number?: string, text = '') => {
  if (!number) return;
  Linking.openURL(`https://wa.me/${number.replace(/[^\d]/g, '')}?text=${encodeURIComponent(text)}`);
};

export const call = (number?: string) => number && Linking.openURL(`tel:${number}`);

/** Current position as [lng, lat], or null if permission is refused / unavailable. */
export async function currentCoords(): Promise<[number, number] | null> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;
  try {
    const last = await Location.getLastKnownPositionAsync();
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return [pos.coords.longitude, pos.coords.latitude];
  } catch {
    return null;
  }
}

export function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[1] - a[1]) / 2) ** 2 + Math.cos(r(a[1])) * Math.cos(r(b[1])) * Math.sin(r(b[0] - a[0]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const fmtDate = (d: string | Date, lang: string, withTime = false) =>
  new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-MR' : lang, {
    day: 'numeric', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });

export const money = (n?: number) => (n == null ? '—' : `${n.toLocaleString()} MRU`);

/** Is the given month window (1-12, can wrap over new year) active now? */
export function inSeason(season?: { startMonth?: number; endMonth?: number }) {
  if (!season?.startMonth || !season?.endMonth) return false;
  const m = new Date().getMonth() + 1;
  const { startMonth: a, endMonth: b } = season;
  return a <= b ? m >= a && m <= b : m >= a || m <= b;
}

export const notify = (title: string, msg?: string) => Alert.alert(title, msg);
