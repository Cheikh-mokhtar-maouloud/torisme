"use client";

import { useState } from "react";
import { api } from "../../client";

/** Set up two-factor sign-in with Google Authenticator / Microsoft Authenticator / Authy. */
export default function MfaSetup() {
  const [setup, setSetup] = useState<{ secret: string; otpauth: string; enabled: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function start() {
    setErr("");
    try {
      setSetup(await api("/api/auth/mfa/setup"));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await api("/api/auth/mfa/setup", { method: "POST", json: { code } });
      setMsg("تم التفعيل. سيُطلب الرمز في كل دخول. سجّل الدخول من جديد الآن.");
      setTimeout(() => (window.location.href = "/admin/login"), 2500);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <>
      <div className="top"><h1>التحقق بخطوتين</h1></div>
      <div className="card" style={{ maxWidth: 640 }}>
        <p>بعد التفعيل، لا يكفي سرقة كلمة المرور لدخول اللوحة: يُطلب أيضاً رمز من 6 أرقام يتغيّر كل 30 ثانية على هاتفك.</p>
        {!setup ? (
          <button className="btn primary" onClick={start}>بدء الإعداد</button>
        ) : (
          <form className="form" onSubmit={confirm}>
            <ol>
              <li>ثبّت تطبيق Google Authenticator أو Microsoft Authenticator.</li>
              <li>اختر «إضافة حساب» ثم «إدخال مفتاح يدوياً»، وانسخ هذا المفتاح:</li>
            </ol>
            <p dir="ltr" style={{ fontFamily: "monospace", fontSize: 18, letterSpacing: 2, background: "#fff", padding: 10, borderRadius: 8 }}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
            <p className="muted">على الهاتف يمكنك أيضاً فتح <a href={setup.otpauth} dir="ltr">هذا الرابط</a> مباشرة.</p>
            <div className="f">
              <label>اكتب الرمز الذي يظهر في التطبيق</label>
              <input type="text" inputMode="numeric" maxLength={6} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </div>
            <button className="btn primary" disabled={code.length !== 6}>تفعيل</button>
          </form>
        )}
        {msg && <p style={{ color: "var(--ok)" }}>{msg}</p>}
        {err && <p className="err">{err}</p>}
      </div>
    </>
  );
}
