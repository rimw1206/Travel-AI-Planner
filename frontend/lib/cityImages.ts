/**
 * Bộ sưu tập hình ảnh phong cảnh chất lượng cao cho các điểm đến du lịch Việt Nam
 */
export const CITY_IMAGES: Record<string, string> = {
  "Đà Lạt": "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80",
  "Đà Nẵng": "https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&auto=format&fit=crop&q=80",
  "Hội An": "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=1200&auto=format&fit=crop&q=80",
  "Nha Trang": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80",
  "Huế": "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=1200&auto=format&fit=crop&q=80",
  "Hà Nội": "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80",
  "TP. Hồ Chí Minh": "https://images.unsplash.com/photo-1583417658709-322197e97495?w=1200&auto=format&fit=crop&q=80",
  "Sài Gòn": "https://images.unsplash.com/photo-1583417658709-322197e97495?w=1200&auto=format&fit=crop&q=80",
  "Phú Quốc": "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=1200&auto=format&fit=crop&q=80",
  "Ninh Bình": "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=1200&auto=format&fit=crop&q=80",
  "Sa Pa": "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80",
  "Quy Nhơn": "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80",
  "Vũng Tàu": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80",
  "Hạ Long": "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80",
};

export const DEFAULT_CITY_IMAGE =
  "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=1200&auto=format&fit=crop&q=80";

export function getCityImage(cityName?: string | null): string {
  if (!cityName) return DEFAULT_CITY_IMAGE;
  const match = Object.keys(CITY_IMAGES).find((c) =>
    cityName.toLowerCase().includes(c.toLowerCase())
  );
  return match ? CITY_IMAGES[match] : DEFAULT_CITY_IMAGE;
}

export function resolveCityImage(cityName?: string | null, _category?: string | null): string {
  return getCityImage(cityName);
}
