/**
 * Declarative description of every resource the ministry staff manage from the dashboard.
 * Adding a field here is enough to show it in the table/form — no other code needed.
 */
export type FieldType =
  | "text" | "textarea" | "number" | "bool" | "date" | "datetime"
  | "select" | "tags" | "localized" | "localizedArea" | "point" | "json";

export type Field = { key: string; label: string; type: FieldType; options?: string[]; required?: boolean };
export type Column = { key: string; label: string; format?: "localized" | "date" | "bool" | "count" };
export type Action = { label: string; patch: Record<string, unknown>; show?: (row: Record<string, unknown>) => boolean; tone?: "ok" | "warn" | "danger" };

export type Resource = {
  title: string;
  endpoint: string;
  listQuery?: string;
  columns: Column[];
  fields?: Field[];
  actions?: Action[];
  canCreate?: boolean;
  canDelete?: boolean;
};

export const REGIONS = [
  "nouakchott_nord", "nouakchott_ouest", "nouakchott_sud", "adrar", "tagant", "dakhlet_nouadhibou",
  "inchiri", "tiris_zemmour", "hodh_ech_chargui", "hodh_el_gharbi", "assaba", "brakna", "trarza", "gorgol", "guidimaka",
];
const STATUS = ["published", "draft"];

export const RESOURCES: Record<string, Resource> = {
  places: {
    title: "الأماكن السياحية",
    endpoint: "/api/places",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [
      { key: "name", label: "الاسم", format: "localized" },
      { key: "category", label: "الفئة" },
      { key: "region", label: "الولاية" },
      { key: "stats.views", label: "المشاهدات" },
      { key: "status", label: "الحالة" },
    ],
    fields: [
      { key: "slug", label: "المعرّف في الرابط (لاتيني)", type: "text", required: true },
      { key: "name", label: "الاسم", type: "localized", required: true },
      { key: "summary", label: "نبذة قصيرة", type: "localizedArea" },
      { key: "description", label: "الوصف", type: "localizedArea" },
      { key: "category", label: "الفئة", type: "select", options: ["historic_city", "archaeological", "nature_reserve", "desert_oasis", "beach", "museum", "mosque_manuscripts", "geological", "market"] },
      { key: "region", label: "الولاية", type: "select", options: REGIONS },
      { key: "location", label: "الموقع", type: "point", required: true },
      { key: "openingHours", label: "أوقات الزيارة", type: "localized" },
      { key: "entryFee.amount", label: "سعر الدخول (أوقية)", type: "number" },
      { key: "bestTimeToVisit", label: "أفضل وقت للزيارة", type: "localized" },
      { key: "access.roadType", label: "نوع الطريق", type: "select", options: ["paved", "track", "sand", "mixed"] },
      { key: "access.needs4x4", label: "يحتاج دفعاً رباعياً", type: "bool" },
      { key: "access.distanceKm", label: "المسافة (كم)", type: "number" },
      { key: "science", label: "الشرح العلمي (للمواقع الجيولوجية)", type: "localizedArea" },
      { key: "images", label: "الصور [{url, caption}]", type: "json" },
      { key: "audioGuide", label: "الدليل الصوتي [{lang, url}]", type: "json" },
      { key: "unesco", label: "تراث عالمي (يونسكو)", type: "bool" },
      { key: "tags", label: "كلمات مفتاحية", type: "tags" },
      { key: "status", label: "الحالة", type: "select", options: STATUS },
    ],
  },
  events: {
    title: "الفعاليات",
    endpoint: "/api/events",
    listQuery: "all=1&from=2000-01-01",
    canCreate: true,
    canDelete: true,
    columns: [
      { key: "title", label: "العنوان", format: "localized" },
      { key: "region", label: "الولاية" },
      { key: "startDate", label: "البداية", format: "date" },
      { key: "endDate", label: "النهاية", format: "date" },
      { key: "status", label: "الحالة" },
    ],
    fields: [
      { key: "title", label: "العنوان", type: "localized", required: true },
      { key: "description", label: "الوصف", type: "localizedArea" },
      { key: "category", label: "النوع", type: "select", options: ["festival", "cultural", "music", "religious", "sport", "seasonal", "exhibition"] },
      { key: "region", label: "الولاية", type: "select", options: REGIONS },
      { key: "location", label: "الموقع", type: "point" },
      { key: "startDate", label: "تاريخ البداية", type: "datetime", required: true },
      { key: "endDate", label: "تاريخ النهاية", type: "datetime", required: true },
      { key: "organizer", label: "المنظِّم", type: "text" },
      { key: "images", label: "الصور [{url}]", type: "json" },
      { key: "status", label: "الحالة", type: "select", options: ["published", "draft", "cancelled"] },
    ],
  },
  experiences: {
    title: "التجارب الموريتانية",
    endpoint: "/api/experiences",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [
      { key: "title", label: "العنوان", format: "localized" },
      { key: "type", label: "النوع" },
      { key: "status", label: "الحالة" },
    ],
    fields: [
      { key: "slug", label: "المعرّف", type: "text", required: true },
      { key: "type", label: "النوع", type: "select", options: ["iron_ore_train", "guetna", "nomad_stay", "adventure", "geology", "caravan"] },
      { key: "title", label: "العنوان", type: "localized", required: true },
      { key: "summary", label: "النبذة", type: "localizedArea" },
      { key: "sections", label: "الأقسام [{title:{ar,fr,en}, body:{...}}]", type: "json" },
      { key: "checklist", label: "ما تحمله معك [{ar,fr,en}]", type: "json" },
      { key: "warnings", label: "التحذيرات [{ar,fr,en}]", type: "json" },
      { key: "stops", label: "المحطات [{name, location}]", type: "json" },
      { key: "season.startMonth", label: "بداية الموسم (رقم الشهر)", type: "number" },
      { key: "season.endMonth", label: "نهاية الموسم (رقم الشهر)", type: "number" },
      { key: "status", label: "الحالة", type: "select", options: STATUS },
    ],
  },
  itineraries: {
    title: "المسارات الجاهزة",
    endpoint: "/api/itineraries",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "title", label: "العنوان", format: "localized" }, { key: "days", label: "الأيام" }, { key: "totalKm", label: "كم" }],
    fields: [
      { key: "slug", label: "المعرّف", type: "text", required: true },
      { key: "title", label: "العنوان", type: "localized", required: true },
      { key: "summary", label: "النبذة", type: "localizedArea" },
      { key: "days", label: "عدد الأيام", type: "number", required: true },
      { key: "totalKm", label: "المسافة الكلية (كم)", type: "number" },
      { key: "stops", label: "المحطات [{day, place:<id>, note}]", type: "json" },
      { key: "status", label: "الحالة", type: "select", options: STATUS },
    ],
  },
  services: {
    title: "دليل الخدمات والحرفيين",
    endpoint: "/api/services",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "name", label: "الاسم", format: "localized" }, { key: "type", label: "النوع" }, { key: "region", label: "الولاية" }, { key: "licensed", label: "مرخّص", format: "bool" }],
    fields: [
      { key: "type", label: "النوع", type: "select", options: ["hotel", "camp", "auberge", "restaurant", "fuel", "atm", "exchange", "hospital", "pharmacy", "police", "artisan", "market"] },
      { key: "name", label: "الاسم", type: "localized", required: true },
      { key: "description", label: "الوصف", type: "localizedArea" },
      { key: "region", label: "الولاية", type: "select", options: REGIONS },
      { key: "location", label: "الموقع", type: "point", required: true },
      { key: "phone", label: "الهاتف", type: "text" },
      { key: "whatsapp", label: "واتساب", type: "text" },
      { key: "crafts", label: "الحِرف (silver, leather, mats…)", type: "tags" },
      { key: "priceRange", label: "الأسعار", type: "select", options: ["$", "$$", "$$$"] },
      { key: "licensed", label: "مرخّص", type: "bool" },
      { key: "licenseNo", label: "رقم الترخيص", type: "text" },
      { key: "status", label: "الحالة", type: "select", options: STATUS },
    ],
  },
  guides: {
    title: "المرشدون",
    endpoint: "/api/guides",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "name", label: "الاسم" }, { key: "languages", label: "اللغات" }, { key: "licenseNo", label: "الترخيص" }, { key: "verified", label: "معتمد", format: "bool" }, { key: "ratingAvg", label: "التقييم" }],
    actions: [
      { label: "اعتماد", patch: { verified: true }, show: (r) => !r.verified, tone: "ok" },
      { label: "إلغاء الاعتماد", patch: { verified: false }, show: (r) => !!r.verified, tone: "warn" },
    ],
    fields: [
      { key: "name", label: "الاسم", type: "text", required: true },
      { key: "bio", label: "نبذة", type: "localizedArea" },
      { key: "languages", label: "اللغات (ar, fr, en…)", type: "tags" },
      { key: "regions", label: "الولايات", type: "tags" },
      { key: "specialties", label: "التخصصات", type: "tags" },
      { key: "dailyRate", label: "السعر اليومي (أوقية)", type: "number" },
      { key: "phone", label: "الهاتف", type: "text" },
      { key: "whatsapp", label: "واتساب", type: "text" },
      { key: "licenseNo", label: "رقم الترخيص", type: "text" },
      { key: "verified", label: "معتمد", type: "bool" },
      { key: "payout.provider", label: "طريقة استلام المال", type: "select", options: ["bankily", "masrvi", "sedad", "bank"] },
      { key: "payout.account", label: "رقم الحساب", type: "text" },
    ],
  },
  agencies: {
    title: "الوكالات المرخّصة",
    endpoint: "/api/agencies",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "name", label: "الاسم" }, { key: "licenseNo", label: "الترخيص" }, { key: "licenseExpiry", label: "انتهاء الترخيص", format: "date" }, { key: "verified", label: "معتمدة", format: "bool" }, { key: "tours", label: "الجولات", format: "count" }],
    actions: [
      { label: "اعتماد", patch: { verified: true }, show: (r) => !r.verified, tone: "ok" },
      { label: "تعليق", patch: { verified: false }, show: (r) => !!r.verified, tone: "warn" },
    ],
    fields: [
      { key: "name", label: "الاسم", type: "text", required: true },
      { key: "description", label: "الوصف", type: "localizedArea" },
      { key: "licenseNo", label: "رقم الترخيص", type: "text", required: true },
      { key: "licenseExpiry", label: "تاريخ انتهاء الترخيص", type: "date" },
      { key: "verified", label: "معتمدة", type: "bool" },
      { key: "regions", label: "الولايات", type: "tags" },
      { key: "phone", label: "الهاتف", type: "text" },
      { key: "whatsapp", label: "واتساب", type: "text" },
      { key: "tours", label: "الجولات [{title, type, durationDays, price}]", type: "json" },
      { key: "payout.provider", label: "طريقة استلام المال", type: "select", options: ["bankily", "masrvi", "sedad", "bank"] },
      { key: "payout.account", label: "رقم الحساب", type: "text" },
    ],
  },
  hosts: {
    title: "الأسر المضيفة (الخيمة)",
    endpoint: "/api/hosts",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "familyName", label: "الأسرة" }, { key: "region", label: "الولاية" }, { key: "pricePerNight", label: "السعر/ليلة" }, { key: "trainingCompleted", label: "أتمّت التدريب", format: "bool" }, { key: "verified", label: "معتمدة", format: "bool" }],
    actions: [
      { label: "اعتماد", patch: { verified: true }, show: (r) => !r.verified, tone: "ok" },
      { label: "تعليق", patch: { verified: false }, show: (r) => !!r.verified, tone: "warn" },
    ],
    fields: [
      { key: "familyName", label: "اسم الأسرة", type: "text", required: true },
      { key: "description", label: "الوصف", type: "localizedArea" },
      { key: "region", label: "الولاية", type: "select", options: REGIONS },
      { key: "approxLocation", label: "الموقع التقريبي", type: "point" },
      { key: "capacity", label: "عدد الضيوف الأقصى", type: "number" },
      { key: "pricePerNight", label: "السعر لليلة للشخص (أوقية)", type: "number", required: true },
      { key: "offerings", label: "ما تقدمه (meals, camel_ride, tea_ceremony…)", type: "tags" },
      { key: "languages", label: "اللغات", type: "tags" },
      { key: "phone", label: "الهاتف", type: "text" },
      { key: "trainingCompleted", label: "أتمّت التدريب", type: "bool" },
      { key: "verified", label: "معتمدة", type: "bool" },
      { key: "payout.provider", label: "طريقة استلام المال", type: "select", options: ["bankily", "masrvi", "sedad", "bank"] },
      { key: "payout.account", label: "رقم الحساب", type: "text" },
    ],
  },
  alerts: {
    title: "الإشعارات الرسمية",
    endpoint: "/api/alerts",
    listQuery: "all=1",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "title", label: "العنوان", format: "localized" }, { key: "type", label: "النوع" }, { key: "severity", label: "الخطورة" }, { key: "endsAt", label: "ينتهي", format: "date" }, { key: "active", label: "مفعّل", format: "bool" }],
    actions: [{ label: "إيقاف", patch: { active: false }, show: (r) => !!r.active, tone: "warn" }],
    fields: [
      { key: "type", label: "النوع", type: "select", options: ["weather", "sandstorm", "closure", "security", "general"] },
      { key: "severity", label: "الخطورة", type: "select", options: ["info", "warning", "danger"] },
      { key: "title", label: "العنوان", type: "localized", required: true },
      { key: "body", label: "النص", type: "localizedArea" },
      { key: "regions", label: "الولايات (فارغ = كل البلد)", type: "tags" },
      { key: "startsAt", label: "يبدأ", type: "datetime" },
      { key: "endsAt", label: "ينتهي", type: "datetime" },
      { key: "active", label: "مفعّل", type: "bool" },
    ],
  },
  roads: {
    title: "حالة الطرق والوقود",
    endpoint: "/api/roads",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "name", label: "الطريق", format: "localized" }, { key: "surface", label: "النوع" }, { key: "condition", label: "الحالة" }, { key: "maxKmWithoutFuel", label: "أطول مسافة بلا وقود" }, { key: "coverage", label: "الشبكة" }, { key: "updatedAt", label: "آخر تحديث", format: "date" }],
    fields: [
      { key: "name", label: "اسم الطريق", type: "localized", required: true },
      { key: "surface", label: "النوع", type: "select", options: ["paved", "track", "sand", "mixed"] },
      { key: "condition", label: "الحالة", type: "select", options: ["good", "fair", "poor", "closed"] },
      { key: "lengthKm", label: "الطول (كم)", type: "number" },
      { key: "maxKmWithoutFuel", label: "أطول مسافة بلا محطة وقود (كم)", type: "number" },
      { key: "coverage", label: "تغطية الشبكة", type: "select", options: ["none", "partial", "good"] },
      { key: "notes", label: "ملاحظات", type: "localizedArea" },
      { key: "geometry", label: "المسار GeoJSON LineString", type: "json" },
    ],
  },
  info: {
    title: "المعلومات العملية",
    endpoint: "/api/info",
    canCreate: true,
    canDelete: true,
    columns: [{ key: "title", label: "العنوان", format: "localized" }, { key: "key", label: "المفتاح" }, { key: "order", label: "الترتيب" }],
    fields: [
      { key: "key", label: "المفتاح", type: "text", required: true },
      { key: "order", label: "الترتيب", type: "number" },
      { key: "icon", label: "الأيقونة", type: "text" },
      { key: "title", label: "العنوان", type: "localized", required: true },
      { key: "body", label: "النص", type: "localizedArea" },
    ],
  },
  reviews: {
    title: "مراجعة التقييمات",
    endpoint: "/api/reviews",
    listQuery: "status=pending",
    columns: [{ key: "authorName", label: "الزائر" }, { key: "targetType", label: "على" }, { key: "rating", label: "النجوم" }, { key: "text", label: "النص" }, { key: "createdAt", label: "التاريخ", format: "date" }],
    actions: [
      { label: "نشر", patch: { status: "approved" }, tone: "ok" },
      { label: "رفض", patch: { status: "rejected" }, tone: "danger" },
    ],
  },
  reports: {
    title: "البلاغات والاستبيانات",
    endpoint: "/api/reports",
    columns: [{ key: "type", label: "النوع" }, { key: "message", label: "الرسالة" }, { key: "rating", label: "الرضا" }, { key: "region", label: "الولاية" }, { key: "status", label: "الحالة" }, { key: "createdAt", label: "التاريخ", format: "date" }],
    actions: [
      { label: "قيد المعالجة", patch: { status: "in_progress" }, show: (r) => r.status === "open" },
      { label: "تم الحل", patch: { status: "resolved" }, show: (r) => r.status !== "resolved", tone: "ok" },
    ],
  },
  trips: {
    title: "متابعة الرحلات الصحراوية",
    endpoint: "/api/trips",
    listQuery: "status=active,overdue,escalated",
    columns: [{ key: "travelerName", label: "المسافر" }, { key: "travelerPhone", label: "الهاتف" }, { key: "people", label: "العدد" }, { key: "expectedReturnAt", label: "العودة المتوقعة", format: "date" }, { key: "status", label: "الحالة" }, { key: "alerts", label: "التنبيهات", format: "count" }],
    actions: [{ label: "تأكيد الوصول", patch: { action: "complete" }, tone: "ok" }],
  },
  bookings: {
    title: "الحجوزات",
    endpoint: "/api/bookings",
    columns: [{ key: "user.name", label: "الزبون" }, { key: "itemType", label: "النوع" }, { key: "startDate", label: "التاريخ", format: "date" }, { key: "amount", label: "المبلغ" }, { key: "payment.provider", label: "الدفع" }, { key: "payment.status", label: "حالة الدفع" }, { key: "status", label: "الحالة" }],
    actions: [
      { label: "تأكيد", patch: { status: "confirmed" }, show: (r) => r.status === "pending", tone: "ok" },
      { label: "إلغاء", patch: { status: "cancelled" }, show: (r) => r.status !== "cancelled", tone: "danger" },
    ],
  },
};

RESOURCES.audit = {
  title: "سجل التعديلات (للمدير)",
  endpoint: "/api/audit",
  columns: [
    { key: "at", label: "التاريخ", format: "date" },
    { key: "userName", label: "الموظف" },
    { key: "action", label: "العملية" },
    { key: "model", label: "القسم" },
    { key: "fields", label: "الحقول" },
    { key: "ip", label: "العنوان" },
  ],
};

export const NAV: { group: string; items: string[] }[] = [
  { group: "المحتوى", items: ["places", "events", "experiences", "itineraries", "info"] },
  { group: "الدليل", items: ["services", "guides", "agencies", "hosts"] },
  { group: "السلامة", items: ["trips", "alerts", "roads"] },
  { group: "الزوار", items: ["bookings", "reviews", "reports"] },
  { group: "الرقابة", items: ["audit"] },
];

/** Arabic labels for enum values shown in tables and select boxes. */
export const LABELS: Record<string, string> = {
  published: "منشور", draft: "مسودة", cancelled: "ملغى", pending: "قيد الانتظار", approved: "منشور", rejected: "مرفوض",
  confirmed: "مؤكد", completed: "مكتمل", active: "جارية", overdue: "متأخرة", escalated: "أُبلغت الجهات", open: "مفتوح",
  in_progress: "قيد المعالجة", resolved: "تم الحل", paid: "مدفوع", unpaid: "غير مدفوع", failed: "فشل",
  nouakchott_nord: "نواكشوط الشمالية", nouakchott_ouest: "نواكشوط الغربية", nouakchott_sud: "نواكشوط الجنوبية", adrar: "آدرار",
  tagant: "تكانت", dakhlet_nouadhibou: "داخلت نواذيبو", inchiri: "إينشيري", tiris_zemmour: "تيرس زمور", hodh_ech_chargui: "الحوض الشرقي",
  hodh_el_gharbi: "الحوض الغربي", assaba: "لعصابة", brakna: "لبراكنة", trarza: "الترارزة", gorgol: "كوركول", guidimaka: "كيدي ماغا",
  historic_city: "مدينة تاريخية", archaeological: "موقع أثري", nature_reserve: "محمية طبيعية", desert_oasis: "صحراء وواحات", beach: "شاطئ",
  museum: "متحف", mosque_manuscripts: "مساجد ومخطوطات", geological: "جيولوجيا", market: "سوق",
  create: "إضافة", update: "تعديل", delete: "حذف", moderate: "مراجعة", status: "تغيير حالة",
  Place: "الأماكن", Event: "الفعاليات", Guide: "المرشدون", Agency: "الوكالات", Host: "الأسر", Booking: "الحجوزات", Review: "التقييمات", Report: "البلاغات",
  refund_requested: "طلب استرداد",
  guide: "مرشد", host: "أسرة مضيفة", tour: "جولة", place: "مكان", agency: "وكالة", service: "خدمة",
  bankily: "بنكيلي", masrvi: "مصرفي", sedad: "سداد", card: "بطاقة", bank: "حساب بنكي",
  road_closed: "طريق مغلق", site_maintenance: "صيانة موقع", safety: "أمان", satisfaction: "استبيان رضا", sos: "SOS", other: "أخرى",
  paved: "معبّد", track: "مسار ترابي", sand: "رملي", mixed: "مختلط", good: "جيدة", fair: "متوسطة", poor: "سيئة", closed: "مغلق",
  none: "لا توجد", partial: "جزئية", info: "معلومة", warning: "تحذير", danger: "خطر",
  weather: "طقس", sandstorm: "عاصفة رملية", closure: "إغلاق", security: "أمن", general: "عام",
  festival: "مهرجان", cultural: "ثقافي", music: "موسيقى", religious: "ديني", sport: "رياضة", seasonal: "موسمي", exhibition: "معرض",
};
export const label = (v: unknown) => (typeof v === "string" && LABELS[v]) || String(v);
