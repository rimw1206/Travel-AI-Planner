import type { ReactNode } from "react";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { AuthProvider } from "../lib/auth";

export const metadata = {
  title: {
    default: "Travel AI Planner — Lập kế hoạch du lịch bằng AI",
    template: "%s · Travel AI Planner",
  },
  description:
    "Nền tảng du lịch thông minh: lập kế hoạch, chỉnh sửa và quản lý hành trình cá nhân hóa qua ngôn ngữ tự nhiên, với phần lõi thuật toán tự dựng.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
