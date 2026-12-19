import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { I18nManager } from 'react-native';
import type { Localized } from './api';

export type Lang = 'ar' | 'fr' | 'en';
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'ar', name: 'العربية' },
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
];

const ar = {
  discover: 'اكتشف', map: 'الخريطة', events: 'الفعاليات', experiences: 'تجارب', safety: 'السلامة', more: 'المزيد',
  search: 'ابحث عن مكان…', categories: 'الفئات', readyRoutes: 'مسارات جاهزة', topPlaces: 'أماكن مميزة', days: 'أيام', km: 'كم',
  inSeason: 'في موسمها الآن', offline: 'أنت غير متصل — تعرض آخر نسخة محفوظة', noData: 'لا توجد بيانات', retry: 'إعادة المحاولة',
  directions: 'الاتجاهات', bestTime: 'أفضل وقت للزيارة', hours: 'أوقات الزيارة', fee: 'سعر الدخول', access: 'الوصول', needs4x4: 'يحتاج دفعاً رباعياً',
  science: 'الشرح العلمي', audioGuide: 'الدليل الصوتي', reviews: 'تقييمات الزوار', writeReview: 'اكتب تقييماً', send: 'إرسال',
  reviewPending: 'شكراً! سيظهر تقييمك بعد المراجعة.', stamp: 'ختم الجواز الرقمي', stamped: 'تم ختم جوازك!', tooFar: 'يجب أن تكون في الموقع',
  addToPlan: 'أضف إلى رحلتي', inPlan: 'في رحلتي', nearMe: 'قريب مني', all: 'الكل', places: 'الأماكن', services: 'الخدمات',
  upcoming: 'القادمة', from: 'من', to: 'إلى', whatToBring: 'ما تحمله معك', warnings: 'تحذيرات', stops: 'المحطات', book: 'احجز',
  sos: 'طوارئ SOS', sosConfirm: 'سيتم إرسال موقعك إلى جهة الاتصال والجهات المختصة. متابعة؟', sosSent: 'تم إرسال طلب المساعدة',
  registerTrip: 'سجّل رحلة صحراوية', myTrips: 'رحلاتي', checkIn: 'أنا بخير (إرسال موقعي)', arrived: 'وصلت بسلام', extend: 'تمديد ساعتين',
  roads: 'حالة الطرق والوقود', practicalInfo: 'معلومات عملية', emergencyNumbers: 'أرقام الطوارئ', expectedReturn: 'العودة المتوقعة',
  travelerName: 'اسمك', phone: 'رقم الهاتف', people: 'عدد الأشخاص', vehicle: 'السيارة', plate: 'رقم اللوحة', guide: 'اسم المرشد',
  emergencyContact: 'جهة الاتصال في الطوارئ', contactName: 'الاسم', route: 'المسار (مكان في كل سطر)', departAt: 'الانطلاق',
  hoursFromNow: 'بعد (ساعات)', save: 'حفظ', tripInfo: 'إذا لم تؤكد وصولك بعد الموعد، يُرسل تنبيه لك ثم لجهة الاتصال ثم للجهات المختصة.',
  surface: 'نوع الطريق', condition: 'الحالة', noFuelFor: 'أطول مسافة بلا وقود', coverage: 'الشبكة',
  language: 'اللغة', restartForDirection: 'أعد تشغيل التطبيق لتطبيق اتجاه الكتابة.', account: 'الحساب', login: 'تسجيل الدخول', logout: 'خروج',
  register: 'إنشاء حساب', name: 'الاسم', emailOrPhone: 'البريد أو الهاتف', password: 'كلمة المرور', nationality: 'الجنسية',
  guides: 'المرشدون المعتمدون', agencies: 'الوكالات المرخّصة', hosts: 'الإقامة عند البدو', crafts: 'الحرف والأسواق',
  planner: 'مخطط رحلتي', planTrip: 'رتّب رحلتي', passport: 'جوازي الرقمي', report: 'بلّغ عن مشكلة', survey: 'استبيان الرضا',
  needLogin: 'سجّل الدخول أولاً', perDay: '/يوم', perNight: '/ليلة', guests: 'عدد الأشخاص', date: 'التاريخ', nights: 'عدد الليالي',
  pay: 'الدفع', payWith: 'ادفع عبر', payerPhone: 'رقم هاتف الدفع', bookingCreated: 'تم إنشاء الحجز', paymentStarted: 'تم إرسال طلب الدفع',
  whatsapp: 'واتساب', call: 'اتصال', verified: 'معتمد', capacity: 'السعة', offerings: 'ما تقدمه الأسرة', tours: 'الجولات',
  reportType: 'نوع البلاغ', message: 'الرسالة', thanks: 'شكراً لك!', rating: 'التقييم', locationShared: 'سيُرفق موقعك الحالي',
  day: 'اليوم', drive: 'قيادة', choosePlaces: 'اختر الأماكن ثم اضغط «رتّب رحلتي»', stamps: 'أختام', alerts: 'تنبيهات رسمية',
  downloadOffline: 'تنزيل المحتوى للاستخدام بدون إنترنت', downloaded: 'تم التنزيل', error: 'حدث خطأ',
  deleteAccount: 'حذف حسابي', deleteInfo: 'سيُحذف حسابك ورحلاتك وتقييماتك وجوازك الرقمي نهائياً. أدخل كلمة المرور للتأكيد.', deleted: 'تم حذف حسابك',
};
type Dict = typeof ar;

const fr: Dict = {
  discover: 'Découvrir', map: 'Carte', events: 'Événements', experiences: 'Expériences', safety: 'Sécurité', more: 'Plus',
  search: 'Rechercher un lieu…', categories: 'Catégories', readyRoutes: 'Itinéraires', topPlaces: 'Lieux phares', days: 'jours', km: 'km',
  inSeason: 'En saison', offline: 'Hors ligne — dernière version enregistrée', noData: 'Aucune donnée', retry: 'Réessayer',
  directions: 'Itinéraire', bestTime: 'Meilleure période', hours: 'Horaires', fee: "Prix d'entrée", access: 'Accès', needs4x4: '4x4 nécessaire',
  science: 'Explication scientifique', audioGuide: 'Audioguide', reviews: 'Avis des visiteurs', writeReview: 'Écrire un avis', send: 'Envoyer',
  reviewPending: 'Merci ! Votre avis sera publié après modération.', stamp: 'Tamponner mon passeport', stamped: 'Passeport tamponné !', tooFar: 'Vous devez être sur place',
  addToPlan: 'Ajouter à mon voyage', inPlan: 'Dans mon voyage', nearMe: 'Près de moi', all: 'Tout', places: 'Lieux', services: 'Services',
  upcoming: 'À venir', from: 'Du', to: 'au', whatToBring: 'À emporter', warnings: 'Avertissements', stops: 'Étapes', book: 'Réserver',
  sos: 'Urgence SOS', sosConfirm: "Votre position sera envoyée à votre contact et aux autorités. Continuer ?", sosSent: "Demande d'aide envoyée",
  registerTrip: 'Déclarer un voyage dans le désert', myTrips: 'Mes voyages', checkIn: 'Tout va bien (envoyer ma position)', arrived: 'Bien arrivé', extend: 'Prolonger de 2 h',
  roads: 'Routes et carburant', practicalInfo: 'Infos pratiques', emergencyNumbers: "Numéros d'urgence", expectedReturn: 'Retour prévu',
  travelerName: 'Votre nom', phone: 'Téléphone', people: 'Personnes', vehicle: 'Véhicule', plate: 'Immatriculation', guide: 'Nom du guide',
  emergencyContact: "Contact d'urgence", contactName: 'Nom', route: 'Itinéraire (un lieu par ligne)', departAt: 'Départ',
  hoursFromNow: 'Dans (heures)', save: 'Enregistrer', tripInfo: "Sans confirmation d'arrivée, une alerte vous est envoyée, puis à votre contact, puis aux autorités.",
  surface: 'Revêtement', condition: 'État', noFuelFor: 'Distance max sans carburant', coverage: 'Réseau',
  language: 'Langue', restartForDirection: "Redémarrez l'application pour appliquer le sens d'écriture.", account: 'Compte', login: 'Connexion', logout: 'Déconnexion',
  register: 'Créer un compte', name: 'Nom', emailOrPhone: 'E-mail ou téléphone', password: 'Mot de passe', nationality: 'Nationalité',
  guides: 'Guides agréés', agencies: 'Agences agréées', hosts: 'Séjour chez les nomades', crafts: 'Artisanat et marchés',
  planner: 'Mon voyage', planTrip: 'Organiser', passport: 'Mon passeport', report: 'Signaler un problème', survey: 'Enquête de satisfaction',
  needLogin: "Connectez-vous d'abord", perDay: '/jour', perNight: '/nuit', guests: 'Personnes', date: 'Date', nights: 'Nuits',
  pay: 'Paiement', payWith: 'Payer avec', payerPhone: 'Téléphone de paiement', bookingCreated: 'Réservation créée', paymentStarted: 'Demande de paiement envoyée',
  whatsapp: 'WhatsApp', call: 'Appeler', verified: 'Agréé', capacity: 'Capacité', offerings: 'Ce que propose la famille', tours: 'Circuits',
  reportType: 'Type', message: 'Message', thanks: 'Merci !', rating: 'Note', locationShared: 'Votre position actuelle sera jointe',
  day: 'Jour', drive: 'route', choosePlaces: 'Choisissez des lieux puis « Organiser »', stamps: 'tampons', alerts: 'Alertes officielles',
  downloadOffline: 'Télécharger pour usage hors ligne', downloaded: 'Téléchargé', error: 'Erreur',
  deleteAccount: 'Supprimer mon compte', deleteInfo: 'Votre compte, vos voyages, avis et passeport seront supprimés définitivement. Entrez votre mot de passe pour confirmer.', deleted: 'Compte supprimé',
};

const en: Dict = {
  discover: 'Discover', map: 'Map', events: 'Events', experiences: 'Experiences', safety: 'Safety', more: 'More',
  search: 'Search a place…', categories: 'Categories', readyRoutes: 'Ready-made routes', topPlaces: 'Highlights', days: 'days', km: 'km',
  inSeason: 'In season now', offline: 'Offline — showing last saved copy', noData: 'No data', retry: 'Retry',
  directions: 'Directions', bestTime: 'Best time to visit', hours: 'Opening hours', fee: 'Entry fee', access: 'Access', needs4x4: '4x4 required',
  science: 'The science', audioGuide: 'Audio guide', reviews: 'Visitor reviews', writeReview: 'Write a review', send: 'Send',
  reviewPending: 'Thanks! Your review will appear after moderation.', stamp: 'Stamp my passport', stamped: 'Passport stamped!', tooFar: 'You must be at the site',
  addToPlan: 'Add to my trip', inPlan: 'In my trip', nearMe: 'Near me', all: 'All', places: 'Places', services: 'Services',
  upcoming: 'Upcoming', from: 'From', to: 'to', whatToBring: 'What to bring', warnings: 'Warnings', stops: 'Stops', book: 'Book',
  sos: 'Emergency SOS', sosConfirm: 'Your location will be sent to your contact and the authorities. Continue?', sosSent: 'Help request sent',
  registerTrip: 'Register a desert trip', myTrips: 'My trips', checkIn: "I'm OK (send my location)", arrived: 'Arrived safely', extend: 'Extend 2 h',
  roads: 'Roads & fuel', practicalInfo: 'Practical info', emergencyNumbers: 'Emergency numbers', expectedReturn: 'Expected return',
  travelerName: 'Your name', phone: 'Phone', people: 'People', vehicle: 'Vehicle', plate: 'Plate number', guide: 'Guide name',
  emergencyContact: 'Emergency contact', contactName: 'Name', route: 'Route (one place per line)', departAt: 'Departure',
  hoursFromNow: 'In (hours)', save: 'Save', tripInfo: "If you don't confirm arrival, an alert goes to you, then your contact, then the authorities.",
  surface: 'Surface', condition: 'Condition', noFuelFor: 'Longest stretch without fuel', coverage: 'Network',
  language: 'Language', restartForDirection: 'Restart the app to apply text direction.', account: 'Account', login: 'Log in', logout: 'Log out',
  register: 'Sign up', name: 'Name', emailOrPhone: 'Email or phone', password: 'Password', nationality: 'Nationality',
  guides: 'Licensed guides', agencies: 'Licensed agencies', hosts: 'Nomad homestays', crafts: 'Crafts & markets',
  planner: 'My trip planner', planTrip: 'Plan my trip', passport: 'My passport', report: 'Report a problem', survey: 'Satisfaction survey',
  needLogin: 'Please log in first', perDay: '/day', perNight: '/night', guests: 'Guests', date: 'Date', nights: 'Nights',
  pay: 'Payment', payWith: 'Pay with', payerPhone: 'Paying phone number', bookingCreated: 'Booking created', paymentStarted: 'Payment request sent',
  whatsapp: 'WhatsApp', call: 'Call', verified: 'Licensed', capacity: 'Capacity', offerings: 'What the family offers', tours: 'Tours',
  reportType: 'Type', message: 'Message', thanks: 'Thank you!', rating: 'Rating', locationShared: 'Your current location will be attached',
  day: 'Day', drive: 'drive', choosePlaces: 'Pick places, then tap “Plan my trip”', stamps: 'stamps', alerts: 'Official alerts',
  downloadOffline: 'Download content for offline use', downloaded: 'Downloaded', error: 'Error',
  deleteAccount: 'Delete my account', deleteInfo: 'Your account, trips, reviews and passport will be permanently deleted. Enter your password to confirm.', deleted: 'Account deleted',
};

/** Labels for enum values coming from the API. */
const enums: Record<Lang, Record<string, string>> = {
  ar: {
    historic_city: 'مدن تاريخية', archaeological: 'مواقع أثرية', nature_reserve: 'محميات طبيعية', desert_oasis: 'صحراء وواحات', beach: 'شواطئ',
    museum: 'متاحف', mosque_manuscripts: 'مساجد ومخطوطات', geological: 'جيولوجيا', market: 'أسواق',
    paved: 'معبّد', track: 'مسار ترابي', sand: 'رملي', mixed: 'مختلط', good: 'جيدة', fair: 'متوسطة', poor: 'سيئة', closed: 'مغلق',
    none: 'لا توجد', partial: 'جزئية', hotel: 'فنادق', camp: 'مخيمات', auberge: 'نُزُل', restaurant: 'مطاعم', fuel: 'وقود', atm: 'صرافات',
    exchange: 'صرف', hospital: 'مستشفيات', pharmacy: 'صيدليات', police: 'شرطة', artisan: 'حرفيون',
    road_closed: 'طريق مغلق', site_maintenance: 'موقع يحتاج صيانة', safety: 'مشكلة أمان', other: 'أخرى',
    festival: 'مهرجان', cultural: 'ثقافي', music: 'موسيقى', religious: 'ديني', sport: 'رياضة', seasonal: 'موسمي', exhibition: 'معرض',
    active: 'جارية', overdue: 'متأخرة', escalated: 'أُبلغت الجهات', completed: 'مكتملة', meals: 'وجبات', camel_ride: 'ركوب الإبل', tea_ceremony: 'الشاي', music_evening: 'أمسية موسيقية', milking: 'حلب الإبل', stargazing: 'مراقبة النجوم', dune_walk: 'نزهة في الكثبان',
  },
  fr: {
    historic_city: 'Villes historiques', archaeological: 'Sites archéologiques', nature_reserve: 'Réserves naturelles', desert_oasis: 'Désert et oasis', beach: 'Plages',
    museum: 'Musées', mosque_manuscripts: 'Mosquées et manuscrits', geological: 'Géologie', market: 'Marchés',
    paved: 'Goudronnée', track: 'Piste', sand: 'Sable', mixed: 'Mixte', good: 'Bon', fair: 'Moyen', poor: 'Mauvais', closed: 'Fermée',
    none: 'Aucun', partial: 'Partiel', hotel: 'Hôtels', camp: 'Campements', auberge: 'Auberges', restaurant: 'Restaurants', fuel: 'Carburant', atm: 'Distributeurs',
    exchange: 'Change', hospital: 'Hôpitaux', pharmacy: 'Pharmacies', police: 'Police', artisan: 'Artisans',
    road_closed: 'Route fermée', site_maintenance: 'Site à entretenir', safety: 'Sécurité', other: 'Autre',
    festival: 'Festival', cultural: 'Culturel', music: 'Musique', religious: 'Religieux', sport: 'Sport', seasonal: 'Saisonnier', exhibition: 'Exposition',
    active: 'En cours', overdue: 'En retard', escalated: 'Autorités alertées', completed: 'Terminé', meals: 'Repas', camel_ride: 'Balade à dos de chameau', tea_ceremony: 'Thé', music_evening: 'Soirée musicale', milking: 'Traite', stargazing: 'Étoiles', dune_walk: 'Balade dans les dunes',
  },
  en: {
    historic_city: 'Historic cities', archaeological: 'Archaeological sites', nature_reserve: 'Nature reserves', desert_oasis: 'Desert & oases', beach: 'Beaches',
    museum: 'Museums', mosque_manuscripts: 'Mosques & manuscripts', geological: 'Geology', market: 'Markets',
    paved: 'Paved', track: 'Track', sand: 'Sand', mixed: 'Mixed', good: 'Good', fair: 'Fair', poor: 'Poor', closed: 'Closed',
    none: 'None', partial: 'Partial', hotel: 'Hotels', camp: 'Camps', auberge: 'Guesthouses', restaurant: 'Restaurants', fuel: 'Fuel', atm: 'ATMs',
    exchange: 'Exchange', hospital: 'Hospitals', pharmacy: 'Pharmacies', police: 'Police', artisan: 'Artisans',
    road_closed: 'Road closed', site_maintenance: 'Site needs maintenance', safety: 'Safety issue', other: 'Other',
    festival: 'Festival', cultural: 'Cultural', music: 'Music', religious: 'Religious', sport: 'Sport', seasonal: 'Seasonal', exhibition: 'Exhibition',
    active: 'Active', overdue: 'Overdue', escalated: 'Authorities alerted', completed: 'Completed', meals: 'Meals', camel_ride: 'Camel ride', tea_ceremony: 'Tea ceremony', music_evening: 'Music evening', milking: 'Camel milking', stargazing: 'Stargazing', dune_walk: 'Dune walk',
  },
};

const DICTS: Record<Lang, Dict> = { ar, fr, en };
export type TKey = keyof Dict;

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => Promise<boolean>;
  t: (k: TKey) => string;
  /** Pick the right language from a {ar, fr, en} object. */
  tr: (o?: Localized | null) => string;
  /** Label of an API enum value. */
  te: (v?: string) => string;
};

const I18n = createContext<Ctx>(null as unknown as Ctx);

function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode;
  return code === 'fr' || code === 'en' ? code : 'ar';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang());

  useEffect(() => {
    AsyncStorage.getItem('lang').then((l) => {
      if (l === 'ar' || l === 'fr' || l === 'en') setLangState(l);
    });
  }, []);

  /** Returns true when the app must be restarted for the RTL/LTR change to apply. */
  const setLang = useCallback(async (l: Lang) => {
    setLangState(l);
    await AsyncStorage.setItem('lang', l);
    const rtl = l === 'ar';
    if (I18nManager.isRTL !== rtl) {
      I18nManager.allowRTL(rtl);
      I18nManager.forceRTL(rtl);
      return true;
    }
    return false;
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      lang,
      setLang,
      t: (k) => DICTS[lang][k] ?? ar[k],
      tr: (o) => (o ? o[lang] || o.ar || o.fr || o.en || '' : ''),
      te: (v) => (v ? enums[lang][v] ?? v : ''),
    }),
    [lang, setLang]
  );
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);
