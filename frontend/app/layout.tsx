import type { ReactNode } from "react";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { AuthProvider } from "../lib/auth";
import { AppDialogRoot } from "../components/AppDialog";

export const metadata = {
  title: {
    default: "Travel AI Planner — Lập kế hoạch du lịch bằng AI",
    template: "%s · Travel AI Planner",
  },
  description:
    "Nền tảng du lịch thông minh: lập kế hoạch, chỉnh sửa và quản lý hành trình cá nhân hóa qua ngôn ngữ tự nhiên, với phần lõi thuật toán tự dựng.",
  keywords: [
    "du lịch AI",
    "travel planner",
    "lập kế hoạch du lịch",
    "itinerary",
    "trip planner",
  ],
  openGraph: {
    title: "Travel AI Planner",
    description:
      "Lập kế hoạch du lịch thông minh bằng AI, tối ưu theo nhu cầu và ngân sách của bạn.",
    type: "website",
    locale: "vi_VN",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-brand-100 selection:text-brand-900">
        <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.11),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(251,191,36,0.10),_transparent_25%)]">
          <AuthProvider>
            {children}
            <AppDialogRoot />
          </AuthProvider>
        </div>
      </body>
    </html>
  );
}
