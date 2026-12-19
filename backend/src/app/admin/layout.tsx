// Rendered per request so each page receives the nonce of its Content-Security-Policy (see src/proxy.ts)
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
