/**
 * Initial data for development and demos.
 *   npm run seed
 * Coordinates of sites are approximate. Events, services, guides, agencies, hosts, roads and
 * practical info are SAMPLE data marked "(مثال)" — the ministry must replace them with verified data.
 */
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { Alert, Event, Experience, InfoPage, Itinerary, Place, Road } from "../src/models/content";
import { Agency, Guide, Host, Service } from "../src/models/directory";
import { User } from "../src/models/user";

const L = (ar: string, fr: string, en: string) => ({ ar, fr, en });
const pt = (lat: number, lng: number) => ({ type: "Point" as const, coordinates: [lng, lat] });
const EX = L(" (مثال)", " (exemple)", " (sample)");
const ex = (l: { ar: string; fr: string; en: string }) => ({ ar: l.ar + EX.ar, fr: l.fr + EX.fr, en: l.en + EX.en });

const places = [
  {
    slug: "chinguetti", category: "historic_city", region: "adrar", unesco: true, location: pt(20.4633, -12.3628),
    name: L("شنقيط", "Chinguetti", "Chinguetti"),
    summary: L("مدينة العلم والمخطوطات، من أقدم مدن القوافل في الصحراء.", "Cité du savoir et des manuscrits, ancienne ville caravanière.", "City of scholarship and manuscripts, an ancient caravan town."),
    description: L(
      "تأسست شنقيط في العصور الوسطى وكانت محطة للقوافل ومنطلقاً للحجاج. تشتهر بمكتباتها العائلية التي تحفظ آلاف المخطوطات، وبمسجدها العتيق ذي المئذنة الحجرية. وهي ضمن مواقع التراث العالمي لليونسكو مع وادان وتيشيت وولاتة.",
      "Fondée au Moyen Âge, Chinguetti était une étape caravanière et un point de départ des pèlerins. Ses bibliothèques familiales conservent des milliers de manuscrits. Inscrite au patrimoine mondial de l'UNESCO avec Ouadane, Tichitt et Oualata.",
      "Founded in the Middle Ages, Chinguetti was a caravan stop and pilgrims' departure point. Its family libraries hold thousands of manuscripts. A UNESCO World Heritage site together with Ouadane, Tichitt and Oualata."
    ),
    bestTimeToVisit: L("من أكتوبر إلى أبريل", "D'octobre à avril", "October to April"),
    access: { roadType: "mixed", needs4x4: false, from: L("أطار", "Atar", "Atar"), distanceKm: 85 },
    tags: ["manuscripts", "unesco", "mosque", "dunes"],
  },
  {
    slug: "ouadane", category: "historic_city", region: "adrar", unesco: true, location: pt(20.9283, -11.6244),
    name: L("وادان", "Ouadane", "Ouadane"),
    summary: L("مدينة حجرية قديمة على حافة الهضبة، كانت مركزاً لتجارة الملح والذهب.", "Ville de pierre accrochée au plateau, ancien centre du commerce du sel et de l'or.", "Stone town on the plateau edge, once a hub of the salt and gold trade."),
    description: L("تطل أطلال المدينة القديمة على واحة نخيل، وتضم أزقة حجرية ومسجداً عتيقاً.", "Les ruines de la vieille ville dominent une palmeraie, avec ruelles de pierre et vieille mosquée.", "The old town ruins overlook a palm grove, with stone alleys and an old mosque."),
    bestTimeToVisit: L("من أكتوبر إلى أبريل", "D'octobre à avril", "October to April"),
    access: { roadType: "track", needs4x4: true, from: L("شنقيط", "Chinguetti", "Chinguetti"), distanceKm: 120 },
    tags: ["unesco", "ruins", "palm grove"],
  },
  {
    slug: "tichitt", category: "historic_city", region: "tagant", unesco: true, location: pt(18.45, -9.5167),
    name: L("تيشيت", "Tichitt", "Tichitt"),
    summary: L("مدينة تاريخية معزولة بعمارة حجرية ملونة ونقوش صخرية قديمة.", "Cité isolée à l'architecture de pierres colorées et gravures rupestres.", "Remote historic town with coloured stone architecture and rock art."),
    access: { roadType: "sand", needs4x4: true, from: L("تجكجة", "Tidjikja", "Tidjikja"), distanceKm: 200 },
    tags: ["unesco", "rock art"],
  },
  {
    slug: "oualata", category: "historic_city", region: "hodh_ech_chargui", unesco: true, location: pt(17.3, -7.0333),
    name: L("ولاتة", "Oualata", "Oualata"),
    summary: L("مشهورة بزخارف جدرانها الطينية الحمراء والبيضاء التي ترسمها النساء.", "Célèbre pour les décors muraux en terre peints par les femmes.", "Famous for the earthen wall decorations painted by women."),
    access: { roadType: "track", needs4x4: true, from: L("النعمة", "Néma", "Néma"), distanceKm: 100 },
    tags: ["unesco", "architecture", "manuscripts"],
  },
  {
    slug: "banc-arguin", category: "nature_reserve", region: "dakhlet_nouadhibou", unesco: true, location: pt(20.0, -16.25),
    name: L("حظيرة حوض آرغين الوطنية", "Parc national du Banc d'Arguin", "Banc d'Arguin National Park"),
    summary: L("ملتقى الصحراء والمحيط، ومن أهم مواقع الطيور المهاجرة في العالم.", "Rencontre du désert et de l'océan, haut lieu mondial des oiseaux migrateurs.", "Where desert meets ocean; a world-class site for migratory birds."),
    description: L("يستقبل ملايين الطيور المهاجرة في الشتاء، ويعيش فيه صيادو إيمراغن الذين يصطادون بطرق تقليدية.", "Accueille des millions d'oiseaux en hiver; les pêcheurs Imraguen y pratiquent une pêche traditionnelle.", "Hosts millions of wintering birds; Imraguen fishermen practise traditional fishing here."),
    bestTimeToVisit: L("من نوفمبر إلى مارس لمشاهدة الطيور", "De novembre à mars pour les oiseaux", "November to March for birds"),
    access: { roadType: "sand", needs4x4: true, from: L("طريق نواكشوط - نواذيبو", "Route Nouakchott - Nouadhibou", "Nouakchott - Nouadhibou road"), distanceKm: 60 },
    tags: ["birds", "unesco", "imraguen", "ocean"],
  },
  {
    slug: "richat", category: "geological", region: "adrar", location: pt(21.124, -11.402),
    name: L("قلب الريشات (عين الصحراء)", "Structure de Richat (Œil du Sahara)", "Richat Structure (Eye of the Sahara)"),
    summary: L("دوائر صخرية متحدة المركز قطرها نحو 40 كم، تُرى بوضوح من الفضاء.", "Cercles concentriques d'environ 40 km, visibles depuis l'espace.", "Concentric rings about 40 km across, clearly visible from space."),
    science: L(
      "ليس فوهة نيزك كما يُظن. هو قبة صخرية ارتفعت من باطن الأرض ثم عرّتها الرياح والمياه عبر ملايين السنين، فظهرت طبقات الصخور الصلبة والهشة على شكل حلقات.",
      "Ce n'est pas un cratère de météorite : c'est un dôme rocheux soulevé puis érodé pendant des millions d'années, révélant des couches dures et tendres en anneaux.",
      "Not a meteorite crater: it is an uplifted rock dome eroded over millions of years, exposing hard and soft layers as rings."
    ),
    access: { roadType: "track", needs4x4: true, from: L("وادان", "Ouadane", "Ouadane"), distanceKm: 40 },
    tags: ["geology", "space", "stargazing"],
  },
  {
    slug: "ben-amira", category: "geological", region: "adrar", location: pt(21.23, -13.62),
    name: L("صخرة بن عميرة", "Monolithe de Ben Amira", "Ben Amira monolith"),
    summary: L("من أكبر الكتل الصخرية المنفردة في العالم، قرب خط قطار المعادن.", "L'un des plus grands monolithes du monde, près de la ligne du train minéralier.", "One of the world's largest monoliths, near the iron-ore railway."),
    science: L("كتلة من الصخور النارية القديمة صمدت أمام التعرية بينما تآكل ما حولها.", "Masse de roche magmatique ancienne qui a résisté à l'érosion.", "An ancient igneous rock mass that resisted erosion while its surroundings wore away."),
    access: { roadType: "track", needs4x4: true, from: L("شوم", "Choum", "Choum"), distanceKm: 45 },
    tags: ["geology", "train"],
  },
  {
    slug: "terjit", category: "desert_oasis", region: "adrar", location: pt(20.25, -13.08),
    name: L("واحة ترجيت", "Oasis de Terjit", "Terjit oasis"),
    summary: L("واحة ظليلة بين جدران صخرية، فيها ينابيع ماء دافئ وبارد.", "Oasis ombragée entre falaises, avec sources chaude et froide.", "A shaded oasis between cliffs with warm and cool springs."),
    access: { roadType: "mixed", needs4x4: false, from: L("أطار", "Atar", "Atar"), distanceKm: 45 },
    tags: ["oasis", "springs", "palm grove"],
  },
  {
    slug: "azougui", category: "archaeological", region: "adrar", location: pt(20.55, -13.13),
    name: L("أزوكي", "Azougui", "Azougui"),
    summary: L("موقع أثري مرتبط بدولة المرابطين قرب أطار.", "Site archéologique lié aux Almoravides, près d'Atar.", "Archaeological site linked to the Almoravids, near Atar."),
    tags: ["almoravids", "history"],
  },
  {
    slug: "tidjikja-palm-groves", category: "desert_oasis", region: "tagant", location: pt(18.55, -11.43),
    name: L("نخيل تجكجة", "Palmeraies de Tidjikja", "Tidjikja palm groves"),
    summary: L("من أهم وجهات موسم الكيطنة في تكانت.", "Destination phare de la guetna au Tagant.", "A major guetna destination in Tagant."),
    tags: ["guetna", "dates"],
  },
  {
    slug: "matmata-guelta", category: "nature_reserve", region: "tagant", location: pt(17.88, -12.11),
    name: L("ڭلتة مطماطة", "Guelta de Matmata", "Matmata guelta"),
    summary: L("بركة جبلية دائمة تعيش فيها آخر تماسيح الصحراء.", "Mare permanente abritant les derniers crocodiles du désert.", "A permanent mountain pool home to the last desert crocodiles."),
    access: { roadType: "track", needs4x4: true },
    tags: ["crocodiles", "nature"],
  },
  {
    slug: "nouakchott-fish-market", category: "market", region: "nouakchott_ouest", location: pt(18.0967, -16.0236),
    name: L("سوق السمك وميناء الصيد التقليدي", "Port de pêche artisanale", "Artisanal fishing port"),
    summary: L("مئات القوارب الملونة تعود بالصيد عند العصر، من أكثر مشاهد العاصمة حيوية.", "Des centaines de pirogues colorées rentrent en fin d'après-midi.", "Hundreds of colourful boats return with their catch in the late afternoon."),
    bestTimeToVisit: L("بعد العصر عند عودة القوارب", "En fin d'après-midi", "Late afternoon"),
    tags: ["ocean", "market", "photography"],
  },
  {
    slug: "national-museum", category: "museum", region: "nouakchott_ouest", location: pt(18.0866, -15.9785),
    name: L("المتحف الوطني", "Musée national", "National Museum"),
    summary: L("مجموعات أثرية وإثنوغرافية عن تاريخ موريتانيا.", "Collections archéologiques et ethnographiques.", "Archaeological and ethnographic collections."),
    tags: ["museum", "history"],
  },
  {
    slug: "cap-blanc", category: "nature_reserve", region: "dakhlet_nouadhibou", location: pt(20.77, -17.05),
    name: L("الرأس الأبيض", "Cap Blanc", "Cap Blanc"),
    summary: L("محمية لفقمة الراهب المتوسطية النادرة.", "Réserve du phoque moine, espèce rare.", "Reserve for the rare monk seal."),
    tags: ["seals", "ocean"],
  },
  {
    slug: "diawling", category: "nature_reserve", region: "trarza", location: pt(16.35, -16.4),
    name: L("حظيرة جاولينغ الوطنية", "Parc national du Diawling", "Diawling National Park"),
    summary: L("أراضٍ رطبة في دلتا نهر السنغال، غنية بالطيور.", "Zones humides du delta du fleuve Sénégal, riches en oiseaux.", "Senegal River delta wetlands, rich in birdlife."),
    tags: ["birds", "wetlands"],
  },
  {
    slug: "koumbi-saleh", category: "archaeological", region: "hodh_ech_chargui", location: pt(15.766, -8.0),
    name: L("كومبي صالح", "Koumbi Saleh", "Koumbi Saleh"),
    summary: L("أطلال يُرجَّح أنها عاصمة إمبراطورية غانا القديمة.", "Ruines considérées comme la capitale de l'empire du Ghana.", "Ruins believed to be the capital of the ancient Ghana Empire."),
    tags: ["history", "ghana empire"],
  },
];

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI missing (copy .env.example to .env.local)");
  // The seed EMPTIES every collection: never let it run against production by accident
  const dbName = new URL(uri.replace(/^mongodb(\+srv)?:/, "http:")).pathname.slice(1) || "test";
  if (process.env.NODE_ENV === "production" && process.env.SEED_CONFIRM_WIPE !== `wipe-${dbName}`) {
    throw new Error(`Refusing to wipe database "${dbName}" in production. If you really mean it: SEED_CONFIRM_WIPE=wipe-${dbName}`);
  }
  await mongoose.connect(uri);
  if (process.env.NODE_ENV !== "production" && (await User.countDocuments({ role: { $ne: "admin" } })) > 50 && process.env.SEED_CONFIRM_WIPE !== `wipe-${dbName}`) {
    throw new Error(`Database "${dbName}" already holds real users: refusing to wipe it (SEED_CONFIRM_WIPE=wipe-${dbName} to force)`);
  }
  console.log("Connected, seeding…");

  await Promise.all([Place, Event, Experience, Itinerary, InfoPage, Alert, Road, Service, Guide, Agency, Host].map((M) => (M as typeof Place).deleteMany({})));
  await Promise.all([Place, Service, Host, Event, Experience].map((M) => (M as typeof Place).syncIndexes()));

  const P = Object.fromEntries((await Place.insertMany(places)).map((p) => [p.slug, p]));

  const now = new Date();
  const y = now.getFullYear();
  const d = (m: number, day: number, yy = y) => new Date(Date.UTC(yy, m - 1, day));
  const next = (m: number, day: number) => (d(m, day) < now ? d(m, day, y + 1) : d(m, day));

  await Event.insertMany([
    {
      title: ex(L("مهرجان مدائن التراث", "Festival des villes anciennes", "Ancient Cities Festival")),
      description: L("مهرجان سنوي يتنقل بين المدن التاريخية الأربع: عروض تراثية، شعر، موسيقى، وسباقات الهجن. التواريخ هنا تجريبية.", "Festival annuel itinérant entre les quatre villes anciennes. Dates indicatives.", "Annual festival rotating between the four ancient cities. Sample dates."),
      category: "festival", region: "adrar", place: P.chinguetti._id, location: P.chinguetti.location,
      startDate: next(12, 20), endDate: next(12, 26),
    },
    {
      title: ex(L("أمسية موسيقى حسانية", "Soirée de musique hassaniya", "Hassaniya music evening")),
      description: L("تيدينيت وآردين وشعر حساني.", "Tidinit, ardine et poésie hassaniya.", "Tidinit, ardin and Hassaniya poetry."),
      category: "music", region: "nouakchott_ouest", place: P["national-museum"]._id, location: P["national-museum"].location,
      startDate: new Date(now.getTime() + 10 * 864e5), endDate: new Date(now.getTime() + 10 * 864e5 + 4 * 36e5),
    },
    {
      title: ex(L("أيام الكيطنة في أطار", "Journées de la guetna à Atar", "Guetna days in Atar")),
      category: "seasonal", region: "adrar", location: pt(20.5169, -13.0499),
      startDate: next(7, 15), endDate: next(8, 15),
    },
    {
      title: ex(L("موسم مراقبة الطيور في آرغين", "Saison d'observation des oiseaux", "Bird-watching season at Arguin")),
      category: "seasonal", region: "dakhlet_nouadhibou", place: P["banc-arguin"]._id, location: P["banc-arguin"].location,
      startDate: next(11, 1), endDate: next(3, 31) > next(11, 1) ? next(3, 31) : d(3, 31, y + 2),
    },
  ]);

  await Experience.insertMany([
    {
      slug: "iron-ore-train", type: "iron_ore_train", regions: ["dakhlet_nouadhibou", "adrar", "tiris_zemmour"],
      title: L("رحلة قطار المعادن (قطار الصحراء)", "Le train du désert (train minéralier)", "The desert iron-ore train"),
      summary: L("من أطول القطارات في العالم، يقطع نحو 700 كم بين الزويرات ونواذيبو عبر الصحراء.", "L'un des plus longs trains du monde, environ 700 km entre Zouérate et Nouadhibou.", "One of the world's longest trains, about 700 km between Zouérate and Nouadhibou."),
      sections: [
        { title: L("كيف تركب", "Comment monter", "How to ride"), body: L("هناك عربة ركاب بتذكرة، ويركب بعض المغامرين فوق عربات الحديد الخام مجاناً، وهذا خطير ويُنصح به فقط مع مرشد.", "Une voiture passagers payante existe ; certains voyagent sur les wagons de minerai, ce qui est dangereux et à faire uniquement avec un guide.", "There is a ticketed passenger car; some travel on top of the ore wagons, which is dangerous and only advised with a guide.") },
        { title: L("المواعيد", "Horaires", "Schedule"), body: L("المواعيد تتغير؛ تُحدَّث من لوحة تحكم الوزارة.", "Horaires variables, mis à jour par le ministère.", "Times vary; updated by the ministry.") },
      ],
      stops: [
        { name: L("نواذيبو", "Nouadhibou", "Nouadhibou"), location: pt(20.94, -17.03) },
        { name: L("شوم", "Choum", "Choum"), location: pt(21.30, -13.05) },
        { name: L("الزويرات", "Zouérate", "Zouérate"), location: pt(22.735, -12.471) },
      ],
      checklist: [L("لثام ونظارات واقية من الغبار", "Chèche et lunettes contre la poussière", "Head scarf and dust goggles"), L("ماء كافٍ (4 لترات على الأقل)", "Eau (au moins 4 litres)", "Water (at least 4 litres)"), L("ملابس دافئة وكيس نوم لليل البارد", "Vêtements chauds et sac de couchage", "Warm clothes and sleeping bag"), L("مصباح يدوي", "Lampe frontale", "Head torch")],
      warnings: [L("خطر السقوط عند الركوب فوق العربات", "Risque de chute sur les wagons", "Risk of falling from the wagons"), L("غبار كثيف وبرد شديد في الليل", "Poussière intense et froid nocturne", "Heavy dust and very cold nights"), L("لا توجد خدمات أثناء الرحلة", "Aucun service pendant le trajet", "No services during the journey")],
    },
    {
      slug: "guetna", type: "guetna", regions: ["adrar", "tagant"], season: { startMonth: 6, endMonth: 9 },
      title: L("موسم الكيطنة", "La guetna (saison des dattes)", "Guetna – the date harvest season"),
      summary: L("في الصيف تنتقل العائلات إلى واحات النخيل لجني التمور والاستجمام. إقامة في الخيام والأكواخ بين النخيل.", "L'été, les familles s'installent dans les palmeraies pour la récolte des dattes.", "In summer families move to palm groves for the date harvest and relaxation."),
      stops: [
        { name: L("أطار", "Atar", "Atar"), location: pt(20.5169, -13.0499) },
        { name: L("تجكجة", "Tidjikja", "Tidjikja"), location: P["tidjikja-palm-groves"].location },
        { name: L("وادان", "Ouadane", "Ouadane"), location: P.ouadane.location },
      ],
      checklist: [L("حماية من الشمس والحر", "Protection contre la chaleur", "Sun and heat protection")],
    },
    {
      slug: "nomad-stay", type: "nomad_stay", regions: ["adrar", "inchiri", "trarza"],
      title: L("الإقامة عند البدو", "Séjour chez les nomades", "Stay with a nomad family"),
      summary: L("ليلة أو أكثر في خيمة أسرة بدوية: الشاي، حليب الإبل، الأمسيات تحت النجوم.", "Une nuit ou plus sous la tente : thé, lait de chamelle, veillées sous les étoiles.", "A night or more in a family tent: tea, camel milk, evenings under the stars."),
      sections: [{ title: L("آداب الضيافة", "Savoir-vivre", "Etiquette"), body: L("يُقدَّم الشاي في ثلاث كؤوس، ومن اللباقة قبولها.", "Le thé est servi en trois verres ; il est poli de les accepter.", "Tea is served in three glasses; it is polite to accept them.") }],
    },
    {
      slug: "geology", type: "geology", regions: ["adrar"],
      title: L("السياحة الجيولوجية", "Tourisme géologique", "Geotourism"),
      summary: L("قلب الريشات، صخرة بن عميرة، وأسطورة نيزك شنقيط.", "Richat, Ben Amira et la légende de la météorite de Chinguetti.", "Richat, Ben Amira and the legend of the Chinguetti meteorite."),
      sections: [{ title: L("نيزك شنقيط", "La météorite de Chinguetti", "The Chinguetti meteorite"), body: L("قطعة نيزكية صغيرة وُصفت عام 1916 قيل إنها جزء من كتلة ضخمة في الصحراء، ولم يُعثر على تلك الكتلة حتى اليوم.", "Un petit fragment décrit en 1916, prétendument issu d'une masse géante jamais retrouvée.", "A small fragment described in 1916, said to come from a giant mass never found since.") }],
      stops: [{ name: P.richat.name, location: P.richat.location }, { name: P["ben-amira"].name, location: P["ben-amira"].location }],
    },
    {
      slug: "adventures", type: "adventure", regions: ["adrar", "dakhlet_nouadhibou"],
      title: L("المغامرات", "Aventures", "Adventures"),
      summary: L("التزلج على الكثبان، جولات الدفع الرباعي، والكايت سيرف على الساحل.", "Sandboard, 4x4 et kitesurf sur la côte.", "Sandboarding, 4x4 tours and kitesurfing on the coast."),
      sections: [
        { title: L("التزلج على الكثبان", "Sandboard", "Sandboarding"), body: L("كثبان شنقيط من أشهر الأماكن.", "Les dunes de Chinguetti sont idéales.", "The Chinguetti dunes are ideal.") },
        { title: L("الكايت سيرف", "Kitesurf", "Kitesurfing"), body: L("رياح قوية ومنتظمة على ساحل نواذيبو.", "Vents forts et réguliers vers Nouadhibou.", "Strong, steady winds around Nouadhibou.") },
      ],
      stops: [{ name: L("كثبان شنقيط", "Dunes de Chinguetti", "Chinguetti dunes"), location: pt(20.45, -12.34) }, { name: L("خليج النجمة - نواذيبو", "Baie de l'Étoile", "Baie de l'Étoile"), location: pt(21.03, -17.0) }],
    },
  ]);

  await Itinerary.insertMany([
    {
      slug: "adrar-3-days", days: 3, totalKm: 420,
      title: L("3 أيام في آدرار", "3 jours dans l'Adrar", "3 days in Adrar"),
      stops: [
        { day: 1, place: P.azougui._id }, { day: 1, place: P.terjit._id },
        { day: 2, place: P.chinguetti._id },
        { day: 3, place: P.ouadane._id }, { day: 3, place: P.richat._id },
      ],
    },
    {
      slug: "ancient-cities-route", days: 10, totalKm: 2200,
      title: L("طريق المدن القديمة", "La route des villes anciennes", "The ancient cities route"),
      summary: L("المدن الأربع المسجلة في التراث العالمي.", "Les quatre villes inscrites à l'UNESCO.", "The four UNESCO-listed towns."),
      stops: [{ day: 1, place: P.chinguetti._id }, { day: 3, place: P.ouadane._id }, { day: 6, place: P.tichitt._id }, { day: 9, place: P.oualata._id }],
    },
  ]);

  await InfoPage.insertMany([
    { key: "visa", order: 1, icon: "passport", title: L("التأشيرة", "Visa", "Visa"), body: L("يُحدَّث من الوزارة وفق الإجراءات الرسمية الحالية.", "À compléter par le ministère selon la procédure officielle en vigueur.", "To be completed by the ministry with the current official procedure.") },
    { key: "currency", order: 2, icon: "cash", title: L("العملة", "Monnaie", "Currency"), body: L("العملة الرسمية هي الأوقية (MRU). يتوفر الدفع بتطبيقات بنكيلي ومصرفي وسداد، والصرافات متوفرة أساساً في المدن الكبرى.", "La monnaie est l'ouguiya (MRU). Paiement mobile via Bankily, Masrvi, Sedad ; distributeurs surtout dans les grandes villes.", "Currency is the ouguiya (MRU). Mobile payment via Bankily, Masrvi, Sedad; ATMs mainly in large cities.") },
    { key: "customs", order: 3, icon: "people", title: L("العادات المحلية", "Coutumes", "Local customs"), body: L("استأذن قبل تصوير الأشخاص. الضيافة والشاي جزء أساسي من الحياة.", "Demandez avant de photographier quelqu'un. L'hospitalité et le thé sont essentiels.", "Ask before photographing people. Hospitality and tea are central.") },
    { key: "dress", order: 4, icon: "shirt", title: L("اللباس المناسب", "Tenue", "What to wear"), body: L("ملابس محتشمة وفضفاضة، ولثام للحماية من الشمس والغبار.", "Vêtements amples et couvrants, chèche contre soleil et poussière.", "Loose, modest clothing and a head scarf for sun and dust.") },
    { key: "emergency", order: 5, icon: "call", title: L("أرقام الطوارئ", "Numéros d'urgence", "Emergency numbers"), body: L("تُدخل الوزارة الأرقام الرسمية المحدثة هنا.", "Le ministère saisit ici les numéros officiels à jour.", "The ministry enters the current official numbers here.") },
  ]);

  await Alert.insertMany([
    { type: "sandstorm", severity: "warning", regions: ["adrar", "inchiri"], title: ex(L("رياح محملة بالغبار", "Vents de sable", "Sand-laden winds")), body: L("تجنب القيادة خارج الطرق المعبدة اليوم.", "Évitez de rouler hors des routes goudronnées aujourd'hui.", "Avoid driving off paved roads today."), endsAt: new Date(now.getTime() + 2 * 864e5) },
  ]);

  await Road.insertMany([
    { name: ex(L("نواكشوط - أطار", "Nouakchott - Atar", "Nouakchott - Atar")), surface: "paved", condition: "good", lengthKm: 440, maxKmWithoutFuel: 200, coverage: "partial", geometry: { type: "LineString", coordinates: [[-15.97, 18.08], [-14.37, 19.75], [-13.05, 20.52]] } },
    { name: ex(L("أطار - شنقيط", "Atar - Chinguetti", "Atar - Chinguetti")), surface: "mixed", condition: "fair", lengthKm: 85, maxKmWithoutFuel: 85, coverage: "partial", geometry: { type: "LineString", coordinates: [[-13.05, 20.52], [-12.36, 20.46]] } },
    { name: ex(L("شنقيط - وادان", "Chinguetti - Ouadane", "Chinguetti - Ouadane")), surface: "track", condition: "fair", lengthKm: 120, maxKmWithoutFuel: 120, coverage: "none", notes: L("سيارة دفع رباعي ضرورية", "4x4 indispensable", "4x4 required"), geometry: { type: "LineString", coordinates: [[-12.36, 20.46], [-11.62, 20.93]] } },
    { name: ex(L("نواكشوط - نواذيبو", "Nouakchott - Nouadhibou", "Nouakchott - Nouadhibou")), surface: "paved", condition: "good", lengthKm: 470, maxKmWithoutFuel: 250, coverage: "partial", geometry: { type: "LineString", coordinates: [[-15.97, 18.08], [-16.2, 20.0], [-17.03, 20.94]] } },
  ]);

  await Service.insertMany([
    { type: "fuel", region: "adrar", name: ex(L("محطة وقود أطار", "Station Atar", "Atar fuel station")), location: pt(20.515, -13.05) },
    { type: "hospital", region: "adrar", name: ex(L("المستشفى الجهوي أطار", "Hôpital régional d'Atar", "Atar regional hospital")), location: pt(20.52, -13.045) },
    { type: "auberge", region: "adrar", name: ex(L("نُزل في شنقيط", "Auberge à Chinguetti", "Guesthouse in Chinguetti")), location: pt(20.46, -12.36), licensed: true, priceRange: "$" },
    { type: "camp", region: "adrar", name: ex(L("مخيم صحراوي قرب وادان", "Campement près d'Ouadane", "Desert camp near Ouadane")), location: pt(20.93, -11.6), licensed: true, priceRange: "$$" },
    { type: "artisan", region: "nouakchott_ouest", name: ex(L("سوق الصناعة التقليدية", "Marché artisanal", "Handicraft market")), location: pt(18.09, -15.97), crafts: ["silver", "leather", "mats"] },
    { type: "atm", region: "nouakchott_ouest", name: ex(L("صراف آلي", "Distributeur", "ATM")), location: pt(18.086, -15.975) },
  ]);

  await Guide.insertMany([
    { name: "Mohamed (مثال)", languages: ["ar", "fr", "en"], regions: ["adrar"], specialties: ["manuscripts", "desert"], dailyRate: 2500, verified: true, licenseNo: "G-0001", bio: L("مرشد في آدرار منذ 10 سنوات.", "Guide dans l'Adrar depuis 10 ans.", "Adrar guide for 10 years."), whatsapp: "+22200000000" },
    { name: "Aminetou (مثال)", languages: ["ar", "fr", "es"], regions: ["dakhlet_nouadhibou"], specialties: ["birds", "iron ore train"], dailyRate: 3000, verified: true, licenseNo: "G-0002", whatsapp: "+22200000001" },
  ]);

  await Agency.insertMany([
    {
      name: "Sahara Voyages (مثال)", licenseNo: "AG-2026-001", licenseExpiry: new Date(y + 1, 11, 31), verified: true, regions: ["adrar", "dakhlet_nouadhibou"], whatsapp: "+22200000002",
      tours: [
        { title: L("رحلة قطار المعادن مع مرشد", "Train du désert accompagné", "Guided iron-ore train trip"), type: "iron_ore_train", durationDays: 2, price: 15000 },
        { title: L("جولة المدن القديمة", "Circuit villes anciennes", "Ancient cities tour"), type: "tour", durationDays: 5, price: 45000 },
        { title: L("التزلج على الكثبان", "Sandboard", "Sandboarding"), type: "adventure", durationDays: 1, price: 4000 },
      ],
    },
  ]);

  await Host.insertMany([
    { familyName: "أهل محمد (مثال)", region: "adrar", approxLocation: pt(20.6, -12.8), capacity: 6, pricePerNight: 2000, offerings: ["meals", "camel_ride", "tea_ceremony", "stargazing"], languages: ["ar", "fr"], verified: true, trainingCompleted: true, description: L("خيمة تقليدية قرب شنقيط.", "Tente traditionnelle près de Chinguetti.", "Traditional tent near Chinguetti.") },
  ]);

  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@tourisme.gov.mr";
  const pass = process.env.SEED_ADMIN_PASSWORD ?? "";
  // Never create the first admin with a guessable password
  if (pass.length < 12 || /changeme/i.test(pass)) {
    throw new Error("Set SEED_ADMIN_PASSWORD in .env.local to a strong password (12+ characters, not the example)");
  }
  await User.updateOne(
    { email },
    { $setOnInsert: { name: "Admin", email, role: "admin", passwordHash: await bcrypt.hash(pass, 12) /* same cost as src/lib/password.ts */ } },
    { upsert: true }
  );

  console.log(`Done: ${places.length} places. Admin login: ${email}`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
