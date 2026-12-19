"use client";

export function Logout() {
  return (
    <button
      className="btn sm"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/admin/login";
      }}
    >
      خروج
    </button>
  );
}
