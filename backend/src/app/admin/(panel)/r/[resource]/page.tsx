"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, fmtDate, getPath } from "../../../client";
import { RESOURCES, label, type Column } from "../../../resources";
import { ResourceForm } from "./form";

type Row = Record<string, any> & { _id: string };

function cell(row: Row, c: Column) {
  const v = getPath(row, c.key);
  if (c.format === "localized") return v?.ar || v?.fr || "—";
  if (c.format === "date") return fmtDate(v);
  if (c.format === "bool") return v ? "✓" : "—";
  if (c.format === "count") return Array.isArray(v) ? v.length : 0;
  if (Array.isArray(v)) return v.map(label).join("، ");
  if (v == null || v === "") return "—";
  if (c.key === "status" || c.key.endsWith(".status") || c.key === "condition") return <span className={`pill ${v}`}>{label(v)}</span>;
  return <bdi>{label(v)}</bdi>;
}

export default function ResourcePage() {
  const { resource } = useParams<{ resource: string }>();
  const r = RESOURCES[resource];
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Row | null | "new">(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!r) return;
    setErr("");
    try {
      const params = new URLSearchParams(r.listQuery ?? "");
      params.set("limit", "200");
      if (q) params.set("q", q);
      const data = await api<{ items: Row[]; total?: number }>(`${r.endpoint}?${params}`);
      setRows(data.items);
      setTotal(data.total ?? data.items.length);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [r, q]);

  useEffect(() => {
    load();
  }, [load]);

  if (!r) return <p className="err">قسم غير موجود</p>;

  async function act(row: Row, patch: Record<string, unknown>) {
    try {
      await api(`${r.endpoint}/${row._id}`, { method: "PATCH", json: patch });
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function remove(row: Row) {
    if (!confirm("حذف هذا العنصر نهائياً؟")) return;
    await api(`${r.endpoint}/${row._id}`, { method: "DELETE" });
    load();
  }

  return (
    <>
      <div className="top">
        <h1>{r.title} <small className="muted">({total})</small></h1>
        <div style={{ display: "flex", gap: 8 }}>
          <input className="search" placeholder="بحث…" value={q} onChange={(e) => setQ(e.target.value)} />
          {r.canCreate && <button className="btn primary" onClick={() => setEditing("new")}>+ إضافة</button>}
        </div>
      </div>
      {err && <p className="err">{err}</p>}

      <table>
        <thead>
          <tr>
            {r.columns.map((c) => <th key={c.key}>{c.label}</th>)}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row._id}>
              {r.columns.map((c) => <td key={c.key}>{cell(row, c)}</td>)}
              <td>
                <div className="acts">
                  {r.actions?.filter((a) => !a.show || a.show(row)).map((a) => (
                    <button key={a.label} className={`btn sm ${a.tone ?? ""}`} onClick={() => act(row, a.patch)}>{a.label}</button>
                  ))}
                  {r.fields && <button className="btn sm" onClick={() => setEditing(row)}>تعديل</button>}
                  {r.canDelete && <button className="btn sm danger" onClick={() => remove(row)}>حذف</button>}
                </div>
              </td>
            </tr>
          ))}
          {!rows.length && (
            <tr><td colSpan={r.columns.length + 1} className="muted">لا توجد عناصر</td></tr>
          )}
        </tbody>
      </table>

      {editing && r.fields && (
        <ResourceForm
          resource={r}
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </>
  );
}
