"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../client";
import { label } from "../resources";

type Bucket = { _id: string; n: number };
type Stats = {
  periodDays: number;
  topPlaces: { _id: string; name: { ar: string }; region: string; stats: { views: number; ratingAvg: number } }[];
  topSearches: Bucket[];
  nationalities: Bucket[];
  visitsByMonth: { _id: { month: string; type: string }; n: number }[];
  visitsByRegion: Bucket[];
  bookings: Bucket[];
  revenue?: { _id: string; amount: number; n: number }[];
  trips: Bucket[];
  openReports: number;
  pendingReviews: number;
  satisfaction: { avg: number | null; n: number };
  users: number;
};

function Bars({ rows }: { rows: Bucket[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="muted">لا توجد بيانات بعد</p>;
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="row" key={r._id}>
          <span>{label(r._id)}</span>
          <div className="bar" style={{ width: `${(r.n / max) * 100}%` }} />
          <span className="muted">{r.n.toLocaleString("en-US")}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [days, setDays] = useState(90);
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<Stats>(`/api/stats?days=${days}`).then(setS).catch((e) => setErr(e.message));
  }, [days]);

  if (err) return <p className="err">{err}</p>;
  if (!s) return <p className="muted">جارٍ التحميل…</p>;

  const count = (rows: Bucket[], id: string) => rows.find((r) => r._id === id)?.n ?? 0;
  const revenue = (s.revenue ?? []).reduce((n, r) => n + r.amount, 0);
  const tripsAlert = count(s.trips, "overdue") + count(s.trips, "escalated");
  const months = [...new Set(s.visitsByMonth.map((v) => v._id.month))];

  return (
    <>
      <div className="top">
        <h1>الإحصائيات</h1>
        <select className="search" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={30}>آخر 30 يوماً</option>
          <option value={90}>آخر 90 يوماً</option>
          <option value={365}>آخر سنة</option>
        </select>
      </div>

      <div className="grid kpis">
        <div className="card kpi"><div className="l">السياح المسجلون</div><div className="v">{s.users}</div></div>
        <div className="card kpi"><div className="l">رحلات صحراوية جارية</div><div className="v">{count(s.trips, "active")}</div></div>
        <Link href="/admin/r/trips" className={`card kpi ${tripsAlert ? "alert" : ""}`}><div className="l">رحلات متأخرة</div><div className="v">{tripsAlert}</div></Link>
        <Link href="/admin/r/reports" className={`card kpi ${s.openReports ? "alert" : ""}`}><div className="l">بلاغات مفتوحة</div><div className="v">{s.openReports}</div></Link>
        <Link href="/admin/r/reviews" className="card kpi"><div className="l">تقييمات تنتظر المراجعة</div><div className="v">{s.pendingReviews}</div></Link>
        <div className="card kpi"><div className="l">رضا الزوار</div><div className="v">{s.satisfaction.avg ?? "—"}<small className="muted"> /5 ({s.satisfaction.n})</small></div></div>
        <div className="card kpi"><div className="l">الحجوزات المؤكدة</div><div className="v">{count(s.bookings, "confirmed") + count(s.bookings, "completed")}</div></div>
        {s.revenue && <div className="card kpi"><div className="l">المدفوعات (أوقية)</div><div className="v">{revenue.toLocaleString("en-US")}</div></div>}
      </div>

      <div className="grid two">
        <div className="card">
          <h2>أكثر الأماكن مشاهدة</h2>
          <Bars rows={s.topPlaces.map((p) => ({ _id: p.name.ar, n: p.stats?.views ?? 0 }))} />
        </div>
        <div className="card">
          <h2>جنسيات الزوار</h2>
          <Bars rows={s.nationalities} />
        </div>
        <div className="card">
          <h2>أكثر عمليات البحث</h2>
          <Bars rows={s.topSearches} />
        </div>
        <div className="card">
          <h2>الزيارات المؤكدة حسب الولاية (الجواز الرقمي)</h2>
          <Bars rows={s.visitsByRegion} />
        </div>
        <div className="card">
          <h2>النشاط الشهري (المواسم)</h2>
          <Bars rows={months.map((m) => ({ _id: m, n: s.visitsByMonth.filter((v) => v._id.month === m).reduce((n, v) => n + v.n, 0) }))} />
        </div>
        {s.revenue && (
          <div className="card">
            <h2>المدفوعات حسب الوسيلة</h2>
            <Bars rows={s.revenue.map((r) => ({ _id: r._id, n: r.amount }))} />
          </div>
        )}
      </div>
    </>
  );
}
