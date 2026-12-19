"use client";

import { useCallback, useEffect, useState } from "react";
import { api, getPath, setPath } from "../../../client";
import { label, type Field, type Resource } from "../../../resources";

const LANGS = [
  ["ar", "العربية"],
  ["fr", "Français"],
  ["en", "English"],
] as const;

const toLocalInput = (v: unknown, withTime: boolean) => {
  if (!v) return "";
  const d = new Date(String(v));
  const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString();
  return withTime ? iso.slice(0, 16) : iso.slice(0, 10);
};

type Lang = "ar" | "fr" | "en";
type LocProps = { onBlurLang?: (lang: Lang) => void; auto?: (lang: Lang) => boolean };

function Input({ f, value, onChange, onBlurLang, auto }: { f: Field; value: any; onChange: (v: unknown) => void } & LocProps) {
  switch (f.type) {
    case "localized":
    case "localizedArea":
      return (
        <div className="loc3">
          {LANGS.map(([k, name]) => (
            <div key={k}>
              <small>{name}{auto?.(k) && <span className="mt"> · ترجمة آلية، راجعها</span>}</small>
              {f.type === "localized" ? (
                <input type="text" className={auto?.(k) ? "auto" : ""} dir={k === "ar" ? "rtl" : "ltr"} value={value?.[k] ?? ""} onChange={(e) => onChange({ ...value, [k]: e.target.value })} onBlur={() => onBlurLang?.(k)} />
              ) : (
                <textarea className={auto?.(k) ? "auto" : ""} dir={k === "ar" ? "rtl" : "ltr"} value={value?.[k] ?? ""} onChange={(e) => onChange({ ...value, [k]: e.target.value })} onBlur={() => onBlurLang?.(k)} />
              )}
            </div>
          ))}
        </div>
      );
    case "textarea":
      return <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return <input type="number" value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />;
    case "bool":
      return <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
    case "date":
    case "datetime":
      return (
        <input
          type={f.type === "date" ? "date" : "datetime-local"}
          value={toLocalInput(value, f.type === "datetime")}
          onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : undefined)}
        />
      );
    case "select":
      return (
        <select value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">—</option>
          {f.options?.map((o) => <option key={o} value={o}>{label(o)}</option>)}
        </select>
      );
    case "tags":
      return (
        <input
          type="text"
          dir="ltr"
          placeholder="قيم مفصولة بفاصلة"
          value={Array.isArray(value) ? value.join(", ") : ""}
          onChange={(e) => onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
        />
      );
    case "point": {
      const [lng, lat] = value?.coordinates ?? ["", ""];
      const set = (la: string, ln: string) =>
        onChange(la !== "" && ln !== "" ? { type: "Point", coordinates: [Number(ln), Number(la)] } : undefined);
      return (
        <div className="loc3" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div><small>خط العرض (Latitude)</small><input type="number" step="any" value={lat} onChange={(e) => set(e.target.value, String(lng))} /></div>
          <div><small>خط الطول (Longitude)</small><input type="number" step="any" value={lng} onChange={(e) => set(String(lat), e.target.value)} /></div>
        </div>
      );
    }
    case "json":
      return <JsonInput value={value} onChange={onChange} />;
    default:
      return <input type="text" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
}

function JsonInput({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(value === undefined ? "" : JSON.stringify(value, null, 2));
  const [bad, setBad] = useState(false);
  return (
    <>
      <textarea
        className="code"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          try {
            onChange(e.target.value.trim() ? JSON.parse(e.target.value) : undefined);
            setBad(false);
          } catch {
            setBad(true);
          }
        }}
      />
      {bad && <div className="err">صيغة JSON غير صحيحة</div>}
    </>
  );
}

export function ResourceForm({
  resource, initial, onClose, onSaved,
}: { resource: Resource; initial: Record<string, any> | null; onClose: () => void; onSaved: () => void }) {
  const [doc, setDoc] = useState<Record<string, any>>(initial ?? {});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // Automatic translation: available only when the server has a translation key
  const [canTranslate, setCanTranslate] = useState(false);
  const [translating, setTranslating] = useState<string[]>([]);
  const [machine, setMachine] = useState<Set<string>>(new Set());
  const locFields = (resource.fields ?? []).filter((f) => f.type === "localized" || f.type === "localizedArea");

  useEffect(() => {
    api<{ available: boolean }>("/api/translate").then((r) => setCanTranslate(r.available)).catch(() => setCanTranslate(false));
  }, []);

  /**
   * Fill the EMPTY languages of the given fields from the language that has text
   * (Arabic first, then French, then English). Text already typed is never overwritten.
   */
  const translateFields = useCallback(
    async (keys: string[], current: Record<string, any>) => {
      const items = keys.flatMap((key) => {
        const v = getPath(current, key) ?? {};
        const src = (["ar", "fr", "en"] as Lang[]).find((l) => v[l]?.trim());
        const missing = (["ar", "fr", "en"] as Lang[]).some((l) => !v[l]?.trim());
        return src && missing ? [{ key, lang: src, text: v[src] }] : [];
      });
      if (!items.length) return;
      setTranslating((t) => [...t, ...items.map((i) => i.key)]);
      setErr("");
      try {
        const { translations } = await api<{ translations: Record<string, Partial<Record<Lang, string>>> }>("/api/translate", {
          method: "POST",
          json: { items },
        });
        const added: string[] = [];
        setDoc((d) => {
          let next = d;
          for (const { key } of items) {
            const v = { ...(getPath(next, key) ?? {}) };
            for (const [l, text] of Object.entries(translations[key] ?? {})) {
              if (text && !v[l]?.trim()) {
                v[l] = text;
                added.push(`${key}.${l}`);
              }
            }
            next = setPath(next, key, v);
          }
          return next;
        });
        setMachine((m) => new Set([...m, ...added]));
      } catch (e) {
        setErr(`تعذرت الترجمة: ${(e as Error).message}`);
      } finally {
        setTranslating((t) => t.filter((k) => !items.some((i) => i.key === k)));
      }
    },
    []
  );

  const missingCount = locFields.filter((f) => {
    const v = getPath(doc, f.key) ?? {};
    const filled = ["ar", "fr", "en"].filter((l) => v[l]?.trim()).length;
    return filled > 0 && filled < 3;
  }).length;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    for (const f of resource.fields ?? []) {
      const v = getPath(doc, f.key);
      if (f.required && (v == null || v === "" || (typeof v === "object" && f.type.startsWith("localized") && !v.ar && !v.fr))) {
        return setErr(`الحقل «${f.label}» مطلوب`);
      }
    }
    // Only send the editable fields
    let payload: Record<string, any> = {};
    for (const f of resource.fields ?? []) {
      const v = getPath(doc, f.key);
      if (v !== undefined) payload = setPath(payload, f.key, v);
    }
    setBusy(true);
    try {
      if (initial?._id) await api(`${resource.endpoint}/${initial._id}`, { method: "PATCH", json: payload });
      else await api(resource.endpoint, { method: "POST", json: payload });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="drawer-bg" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="top">
          <h1>{initial ? "تعديل" : "إضافة"} — {resource.title}</h1>
          <button className="btn" onClick={onClose}>إغلاق</button>
        </div>
        {!canTranslate && locFields.length > 0 && (
          <div className="translate-bar" style={{ background: "#fdf3dc", borderColor: "#ecd3a6", color: "var(--warn)" }}>
            الترجمة التلقائية متوقفة في إعدادات الخادم (TRANSLATE_PROVIDER=none).
          </div>
        )}
        {canTranslate && locFields.length > 0 && (
          <div className="translate-bar">
            <span>اكتب النص بلغة واحدة، وتُملأ اللغتان الأخريان تلقائياً عند الانتقال إلى الحقل التالي.</span>
            <button type="button" className="btn sm" disabled={!missingCount || translating.length > 0} onClick={() => translateFields(locFields.map((f) => f.key), doc)}>
              {translating.length ? "جارٍ الترجمة…" : `ترجمة كل الحقول الناقصة${missingCount ? ` (${missingCount})` : ""}`}
            </button>
          </div>
        )}
        <form className="form" onSubmit={save}>
          {resource.fields!.map((f) => {
            const loc = f.type === "localized" || f.type === "localizedArea";
            return (
              <div className="f" key={f.key}>
                <label>
                  {f.label}{f.required && " *"}
                  {loc && translating.includes(f.key) && <span className="mt"> · جارٍ الترجمة…</span>}
                </label>
                <Input
                  f={f}
                  value={getPath(doc, f.key)}
                  onChange={(v) => {
                    // A language the person retypes is no longer marked as machine-translated
                    if (loc) {
                      const before = getPath(doc, f.key) ?? {};
                      setMachine((m) => new Set([...m].filter((x) => !(x.startsWith(f.key + ".") && (v as any)?.[x.slice(f.key.length + 1)] !== before[x.slice(f.key.length + 1)]))));
                    }
                    setDoc((d) => {
                      let next = setPath(d, f.key, v);
                      // Latin link id made from the French or English name, unless typed by hand
                      if (f.key === "name" && resource.fields?.some((x) => x.key === "slug") && !d.slugTouched) {
                        const src = (v as any)?.fr || (v as any)?.en || "";
                        const slug = src.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
                        if (slug) next = setPath(next, "slug", slug);
                      }
                      if (f.key === "slug") next = { ...next, slugTouched: true };
                      return next;
                    });
                  }}
                  onBlurLang={
                    loc && canTranslate
                      ? (lang) => {
                          const v = getPath(doc, f.key) ?? {};
                          const othersEmpty = (["ar", "fr", "en"] as Lang[]).filter((l) => l !== lang).every((l) => !v[l]?.trim());
                          if (v[lang]?.trim() && othersEmpty) translateFields([f.key], doc);
                        }
                      : undefined
                  }
                  auto={loc ? (lang) => machine.has(`${f.key}.${lang}`) : undefined}
                />
              </div>
            );
          })}
          {err && <div className="err">{err}</div>}
          <button className="btn primary" disabled={busy}>{busy ? "…" : "حفظ"}</button>
        </form>
      </div>
    </div>
  );
}
