import type { ReactNode } from "react";

export const metadata = {
  title: "Travel AI Planner",
  description: "Lập kế hoạch du lịch cá nhân hóa bằng AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
