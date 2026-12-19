"use client";

/** Fetch helper for the dashboard: the session cookie is sent automatically. */
export async function api<T = any>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    credentials: "same-origin",
  });
  if (res.status === 401) {
    window.location.href = "/admin/login";
    throw new Error("401");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

export function getPath(o: any, path: string) {
  return path.split(".").reduce((v, k) => (v == null ? undefined : v[k]), o);
}

export function setPath(o: any, path: string, value: unknown) {
  const keys = path.split(".");
  const copy = structuredClone(o ?? {});
  let cur = copy;
  keys.slice(0, -1).forEach((k) => {
    if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  });
  cur[keys[keys.length - 1]] = value;
  return copy;
}

export const fmtDate = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("ar-MR", { year: "numeric", month: "short", day: "numeric" }) : "—");
