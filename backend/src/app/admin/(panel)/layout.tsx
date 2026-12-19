import Link from "next/link";
import { NAV, RESOURCES } from "../resources";
import { Logout } from "./logout";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">السياحة الموريتانية</div>
        <div className="brand-sub">لوحة تحكم الوزارة</div>
        <nav className="nav">
          <Link href="/admin">الإحصائيات</Link>
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="nav-group">{g.group}</div>
              {g.items.map((k) => (
                <Link key={k} href={`/admin/r/${k}`}>{RESOURCES[k].title}</Link>
              ))}
            </div>
          ))}
        </nav>
        <div style={{ marginTop: 24, display: "grid", gap: 8 }}>
          <Link href="/admin/mfa" className="btn sm" style={{ textAlign: "center" }}>التحقق بخطوتين</Link>
          <Logout />
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
