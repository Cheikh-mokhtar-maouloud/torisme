"use client";

import { useState } from "react";

const STAFF = ["admin", "editor", "operator"];

export default function Login() {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState<string | null>(null); // set when the account asks for an authenticator code
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function post(url: string, payload: object) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
  }

  function done(data: { user?: { role?: string } }) {
    if (!STAFF.includes(data.user?.role ?? "")) return setErr("هذا الحساب ليس لموظفي الوزارة");
    window.location.href = "/admin";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    if (!ticket) {
      const r = await post("/api/auth/login", { login, password });
      setBusy(false);
      if (r.status === 429) return setErr("محاولات كثيرة، حاول بعد قليل");
      if (!r.ok) return setErr("بيانات الدخول غير صحيحة");
      if (r.data.mfaRequired) return setTicket(r.data.ticket);
      return done(r.data);
    }
    const r = await post("/api/auth/mfa/verify", { ticket, code });
    setBusy(false);
    if (r.status === 401 && /expired/i.test(r.data.error ?? "")) {
      setTicket(null);
      return setErr("انتهت المهلة، أعد إدخال كلمة المرور");
    }
    if (!r.ok) return setErr(r.status === 429 ? "رموز خاطئة كثيرة، حاول لاحقاً" : "الرمز غير صحيح");
    done(r.data);
  }

  return (
    <div className="login card">
      <div className="brand" style={{ color: "var(--accent)" }}>السياحة الموريتانية</div>
      <p className="muted">لوحة تحكم الوزارة</p>
      <form className="form" onSubmit={submit}>
        {!ticket ? (
          <>
            <div className="f">
              <label>البريد الإلكتروني أو الهاتف</label>
              <input type="text" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" />
            </div>
            <div className="f">
              <label>كلمة المرور</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
          </>
        ) : (
          <div className="f">
            <label>رمز التحقق من تطبيق المصادقة (6 أرقام)</label>
            <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
          </div>
        )}
        {err && <div className="err">{err}</div>}
        <button className="btn primary" disabled={busy || (!!ticket && code.length !== 6)}>{busy ? "…" : ticket ? "تحقق" : "دخول"}</button>
      </form>
    </div>
  );
}
