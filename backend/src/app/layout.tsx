import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "السياحة الموريتانية — لوحة التحكم",
  description: "لوحة تحكم وزارة السياحة: الأماكن، الفعاليات، الخدمات، السلامة والإحصائيات",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
