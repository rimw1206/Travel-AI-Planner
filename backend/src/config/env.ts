import dotenv from "dotenv";
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required("DATABASE_URL"),
  /**
   * Secret ký JWT cho module auth (xem .env.example).
   * Production BẮT BUỘC khai JWT_SECRET — không có giá trị dự phòng.
   * Chỉ môi trường phát triển mới được dùng secret dự phòng (có warning).
   */
  jwtSecret: ((): string => {
    const secret = process.env.JWT_SECRET;
    if (secret) return secret;
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "JWT_SECRET bắt buộc phải được đặt khi NODE_ENV=production — không dùng giá trị dự phòng"
      );
    }
    console.warn(
      "[env] ⚠️ JWT_SECRET chưa được đặt — dùng secret dự phòng CHỈ cho môi trường phát triển."
    );
    return "dev-only-insecure-secret-change-me";
  })(),
  gemini: {
    apiKey: process.env.GEMINI_API_KEY ?? "",
    model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
  },
  googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY ?? "",
  vietmapApiKey: process.env.VIETMAP_API_KEY ?? "",
};
