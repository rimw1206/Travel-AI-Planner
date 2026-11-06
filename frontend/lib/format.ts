/** Định dạng tiền tệ / số dùng chung cho toàn frontend. */

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

export const formatVND = (amount: number): string =>
  vndFormatter.format(Number.isFinite(amount) ? amount : 0);

/** Rút gọn: 1.200.000 → "1,2 tr" — dùng ở chip/label diện tích hẹp. */
export function formatVndCompact(amount: number): string {
  if (!Number.isFinite(amount)) return "0 ₫";
  if (Math.abs(amount) >= 1_000_000) {
    const tr = amount / 1_000_000;
    return `${tr % 1 === 0 ? tr.toFixed(0) : tr.toFixed(1).replace(".", ",")} tr`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `${Math.round(amount / 1000)}k`;
  }
  return `${amount} ₫`;
}

/** "2026-10-15" | Date → "15/10/2026" */
export function formatDateVN(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return String(input);
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "0%";
  return `${value.toFixed(digits)}%`;
}

/** Dải giá theo priceLevel 1-4 → nhãn hiển thị. */
export function priceLevelLabel(level?: number | null): string {
  switch (level) {
    case 1:
      return "$";
    case 2:
      return "$$";
    case 3:
      return "$$$";
    case 4:
      return "$$$$";
    default:
      return "—";
  }
}
