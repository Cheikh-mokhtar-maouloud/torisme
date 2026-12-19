# Visit Mauritania — Ministry of Tourism App

A complete project in two parts:

| Folder | Stack | Contents |
|---|---|---|
| `backend/` | Next.js 16 + MongoDB (Mongoose) | REST API + the Ministry's admin dashboard (Arabic, RTL) |
| `mobile/` | React Native (Expo SDK 58, Expo Router) | Tourist app for Android and iOS, in Arabic, French and English |

---

## Screenshots

### Mobile app (tourist)

| Discover | Place details | Events |
|---|---|---|
| ![Discover](docs/screenshots/mobile-discover.png) | ![Place details](docs/screenshots/mobile-place.png) | ![Events](docs/screenshots/mobile-events.png) |

| Experiences | Safety | More |
|---|---|---|
| ![Experiences](docs/screenshots/mobile-experiences.png) | ![Safety](docs/screenshots/mobile-safety.png) | ![More](docs/screenshots/mobile-more.png) |

> Captured from the Expo web preview with the sample seed data, interface set to English. On a phone the **Map** tab shows a native map (`react-native-maps`); the web preview only lists the places, so it is not shown here.

### Ministry dashboard (admin)

| Sign-in | Statistics |
|---|---|
| ![Sign-in](docs/screenshots/dashboard-login.png) | ![Statistics](docs/screenshots/dashboard-stats.png) |

| Tourist places | Editing a place (Arabic / French / English) |
|---|---|
| ![Tourist places](docs/screenshots/dashboard-places.png) | ![Editing a place](docs/screenshots/dashboard-edit.png) |

| Licensed guides | Roads & fuel status |
|---|---|
| ![Licensed guides](docs/screenshots/dashboard-guides.png) | ![Roads & fuel status](docs/screenshots/dashboard-roads.png) |

> The statistics page is shown on a freshly seeded database, so most counters are still at zero.

---

## 1. Requirements

- Node.js 20 or later
- MongoDB: either local (MongoDB Community) or free on **MongoDB Atlas**
- The **Expo Go** app on your phone to try the mobile app

## 2. Running the server and the dashboard

```bash
cd backend
npm install
cp .env.example .env.local      # then set MONGODB_URI and a strong admin password (at least 10 characters, not a common one)
# Both secrets are mandatory (the server refuses to start without them):
echo "JWT_SECRET=$(openssl rand -base64 48)"  >> .env.local
echo "CRON_SECRET=$(openssl rand -base64 48)" >> .env.local
npm run seed                    # loads the initial data and creates the admin account
npm run dev                     # http://localhost:3000/admin
```

Sign in to the dashboard with the email and password set in `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

## 3. Running the mobile app

```bash
cd mobile
npm install
cp .env.example .env            # set the server address: your computer's IP on the network, not localhost
npx expo start                  # scan the QR code with Expo Go
```

> On the phone, `localhost` points to the phone itself, so use your computer's address, e.g. `http://192.168.1.10:3000`.

---

## 4. What the project includes

### Tourist app (mobile)
- **Discover**: search, categories, official alerts, seasonal experiences (e.g. the Guetna date harvest appears automatically in season), ready-made routes.
- **Map**: places and services (hotels, camps, fuel, ATMs, hospitals, craftspeople) + "Near me".
- **Events**: sorted by month with filtering by region, sharing and directions.
- **Experiences**: the iron-ore train, the Guetna, staying with a nomad family, geotourism, adventures. Each experience has sections, a "what to bring" list, warnings and stops, plus bookable agency offers.
- **Place page**: description, best time to visit, entry fee, access route, scientific explanation, audio guide, directions, reviews, and a digital passport stamp when you are on site.
- **Safety**: SOS button that sends your location, desert trip registration, "I'm OK", "Arrived safely" and extending the return time, road and fuel status.
- **More**: account, language (with RTL layout), trip planner, guides, agencies, host families, crafts, services, digital passport, practical info, reports, satisfaction survey, downloading content for offline use.
- **Offline mode**: everything displayed is cached on the phone automatically, and the latest copy is shown when the network drops.
- **Booking and payment**: book a guide, a host family or a tour, then pay with Bankily, Masrvi, Sedad or card.

### Ministry dashboard (backend/admin)
- Statistics: most viewed places, nationalities, searches, monthly activity, visits by region, payments, visitor satisfaction, overdue trips and open reports.
- No-code management of all content: places, events, experiences, routes, practical info, services, guides, agencies, host families, official notices, road status.
- Approve or suspend guides, agencies and host families, moderate reviews before publishing, and follow up on reports, bookings and desert trips.
- **Automatic translation**: staff write the text in one language, and when they move to the next field the other two languages are filled in automatically (existing text is never overwritten). Machine translations are highlighted until reviewed, and a "Translate all missing fields" button is available. It works for free without any key via MyMemory (daily limit; set `MYMEMORY_EMAIL` to raise it). For higher quality, set `ANTHROPIC_API_KEY` (Claude) or `DEEPL_API_KEY` in `.env.local`.
- To add a new field to any form, just edit `backend/src/app/admin/resources.ts`.

---

## 5. Overdue trip alerts

This request must run every 10 to 15 minutes from any scheduler (server cron, Vercel Cron, GitHub Actions…):

```bash
curl -X POST -H "x-cron-secret: $CRON_SECRET" https://YOUR-DOMAIN/api/trips/check-overdue
```

Escalation: a message to the traveller when the return time passes → the emergency contact after 2 hours → the authorities after 6 hours. The delays can be changed in `.env.local`.
Messages are printed to the server log until an SMS provider is configured in `SMS_API_URL`.

## 6. Payments (Bankily, Masrvi, Sedad, card)

The code is in `backend/src/lib/payments/index.ts`. Banks only share their API documentation after a merchant contract is signed, so:
- As long as the `BANKILY_*`, `MASRVI_*` and `SEDAD_*` variables are empty, payments run in **sandbox mode** and can be confirmed from the app.
- Once each bank's official documentation is received, update the `initiatePayment` and `parseCallback` functions, especially signature verification.
- Bank notification URL: `https://YOUR-DOMAIN/api/payments/callback/bankily` (likewise `masrvi`, `sedad` and `card`).

## 7. Seed data

Coordinates of historic and natural sites are approximate. **Events, services, guides, agencies, host families, road status and practical info are all samples**, marked "(sample)", and must be replaced by the Ministry with confirmed official data before launch — especially emergency numbers and visa procedures.

## 8. Deployment

- **Server**: Vercel or any Node server (`npm run build && npm start`) with a MongoDB Atlas database.
- **App**: `npx eas-cli@latest build -p android` and `-p ios`, then publish to both stores.
- **Android maps**: put your Google Maps key in `mobile/app.json` in place of `GOOGLE_MAPS_ANDROID_API_KEY`.

## Security

The audit report and fixes are in `SECURITY.md`. To re-run the penetration tests (six rounds, 120 attacks): `cd backend && npm run security:all`.

**Two-factor authentication for staff:** in the dashboard → "Two-step verification" → scan the key with Google/Microsoft Authenticator. Once all staff have enabled it, set `STAFF_MFA_REQUIRED=true`.

Staff roles: `admin` (everything), `editor` (content only), `operator` (operations room: trips, SOS and bookings). The role is set in the `role` field of the staff account in the database.

## 9. Suggested next steps

1. Upload images and audio files from the dashboard to cloud storage (currently entered as URLs).
2. Offline maps (download map tiles for Adrar and the desert roads).
3. Push notifications for official alerts and nearby events.
4. Add Spanish and Chinese to the app interface (the content already supports them in the database).
5. Dedicated accounts for guides, agencies and host families to manage their own bookings.

---

## API reference

| Route | Description |
|---|---|
| `GET /api/places?category=&region=&q=&lat=&lng=&radiusKm=` | Places (text + geo search) |
| `GET /api/events?region=&from=&to=` | Upcoming events |
| `GET /api/experiences`, `/api/itineraries`, `/api/info`, `/api/alerts`, `/api/roads` | Content |
| `GET /api/services?type=&lat=&lng=` | Services and craftspeople directory |
| `GET /api/guides`, `/api/agencies`, `/api/hosts` | Approved entries only, for the public |
| `POST /api/auth/register`, `/api/auth/login`, `GET/PATCH /api/auth/me` | Accounts |
| `POST /api/planner` | Order a trip from a list of places |
| `POST /api/passport` | Digital passport stamp (GPS-verified) |
| `GET/POST /api/reviews`, `PATCH /api/reviews/:id` | Reviews and moderation |
| `POST /api/reports` | Report / survey / SOS |
| `POST /api/trips`, `PATCH /api/trips/:id`, `POST /api/trips/check-overdue` | Desert trips |
| `POST /api/bookings`, `POST /api/payments/initiate` | Booking and payment |
| `GET /api/stats` | Ministry statistics (staff only) |

Creating, editing and deleting content (`POST`, `PATCH`, `DELETE`) is restricted to `admin` and `editor` accounts.
