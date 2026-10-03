import type { ReactNode } from "react";
import "../app/globals.css"; // Đảm bảo import CSS của Next.js/Tailwind

export const metadata = {
  title: "Travel AI Planner",
  description: "Lập kế hoạch du lịch cá nhân hóa bằng AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body className="antialiased text-gray-900 bg-gray-50 m-0 p-0">
        {children}
      </body>
    </html>
  );
}
