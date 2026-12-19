import type { GeoPoint, Localized } from './api';

export type Place = {
  _id: string; slug: string; name: Localized; summary?: Localized; description?: Localized; category: string; region: string;
  location: GeoPoint; images?: { url: string; caption?: Localized }[]; openingHours?: Localized; bestTimeToVisit?: Localized;
  entryFee?: { amount?: number; currency?: string }; science?: Localized; unesco?: boolean;
  access?: { roadType?: string; needs4x4?: boolean; from?: Localized; distanceKm?: number };
  audioGuide?: { lang: string; url: string }[];
  stats?: { views: number; ratingAvg: number; ratingCount: number };
};
export type EventItem = {
  _id: string; title: Localized; description?: Localized; category: string; region: string; startDate: string; endDate: string;
  location?: GeoPoint; place?: Place; organizer?: string;
};
export type Experience = {
  _id: string; slug: string; type: string; title: Localized; summary?: Localized; sections?: { title: Localized; body: Localized }[];
  checklist?: Localized[]; warnings?: Localized[]; stops?: { name: Localized; location?: GeoPoint }[];
  season?: { startMonth?: number; endMonth?: number };
};
export type Itinerary = { _id: string; slug: string; title: Localized; summary?: Localized; days: number; totalKm?: number; stops: { day: number; place: Place; note?: Localized }[] };
export type Service = { _id: string; type: string; name: Localized; description?: Localized; region: string; location: GeoPoint; phone?: string; whatsapp?: string; licensed?: boolean; crafts?: string[]; priceRange?: string };
export type Guide = { _id: string; name: string; bio?: Localized; languages?: string[]; regions?: string[]; specialties?: string[]; dailyRate?: number; whatsapp?: string; phone?: string; ratingAvg?: number; licenseNo?: string };
export type Agency = { _id: string; name: string; description?: Localized; licenseNo: string; whatsapp?: string; phone?: string; ratingAvg?: number; tours: { _id: string; title: Localized; type: string; durationDays?: number; price?: number }[] };
export type Host = { _id: string; familyName: string; description?: Localized; region: string; capacity: number; pricePerNight: number; offerings?: string[]; languages?: string[]; whatsapp?: string; phone?: string; ratingAvg?: number };
export type Road = { _id: string; name: Localized; surface: string; condition: string; lengthKm?: number; maxKmWithoutFuel?: number; coverage: string; notes?: Localized; updatedAt: string };
export type AlertItem = { _id: string; type: string; severity: 'info' | 'warning' | 'danger'; title: Localized; body?: Localized; regions?: string[] };
export type InfoPage = { _id: string; key: string; icon?: string; title: Localized; body?: Localized };
export type Trip = {
  _id: string; travelerName: string; status: string; departAt: string; expectedReturnAt: string; route: { name: string }[];
  emergencyContact: { name: string; phone: string };
};
export type Review = { _id: string; authorName?: string; rating: number; text?: string; createdAt: string };
