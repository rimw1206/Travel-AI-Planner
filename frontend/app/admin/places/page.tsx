"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import AdminTable, { type Column } from "../../../components/AdminTable";

const MapLocationPickerModal = dynamic(
  () => import("../../../components/MapLocationPickerModal"),
  { ssr: false }
);
import {
  IconPlus,
  IconCheck,
  IconPin,
  IconMap,
  IconUpload,
  IconDownload,
  IconShield,
} from "../../../components/Icons";
import { CITIES } from "../../../lib/mockPlaces";
import { apiFetch } from "../../../lib/auth";
import { CATEGORY_STYLE, FALLBACK_STYLE, PRICE_SOURCE_LABEL } from "../../../components/PlaceCard";
import { formatVND } from "../../../lib/format";
import type { Place } from "../../../lib/types";
import { compressImageFile } from "../../../lib/imageUtils";
import { confirmModal } from "../../../components/AppDialog";

/**
 * Quản lý địa điểm — /admin/places
 *
 * CRUD thật qua `GET/POST/PUT/DELETE /api/destinations`
 * (xem backend/src/controllers/placeController.ts). Ghi dữ liệu yêu cầu
 * role ADMIN; đọc thì công khai.
 */

/** Chỉ gửi các field cho phép trong whitelist — slug và rating do server tự động xử lý. */
function toPayload(p: Place) {
  return {
    name: p.name.trim(),
    category: p.category,
    city: p.city,
    address: p.address?.trim() || null,
    openingHours: p.openingHours
      ? typeof p.openingHours === "string"
        ? p.openingHours.trim()
        : JSON.stringify(p.openingHours)
      : null,
    latitude: p.latitude != null && !isNaN(Number(p.latitude)) ? Number(p.latitude) : null,
    longitude: p.longitude != null && !isNaN(Number(p.longitude)) ? Number(p.longitude) : null,
    description: p.description?.trim() || null,
    images: Array.isArray(p.images)
      ? p.images
          .map((img: any) => {
            if (typeof img === "string") {
              return { url: img.trim(), caption: null };
            }
            return {
              url: String(img?.url || "").trim(),
              caption: img?.caption ? String(img.caption).trim() : null,
            };
          })
          .filter((img) => Boolean(img.url))
      : [],
    tags: p.tags ?? [],
    priceLevel: p.priceLevel ?? 1,
    avgPriceVnd: p.avgPriceVnd ?? 0,
    priceSource: p.priceSource ?? "MANUAL",
  };
}

export default function AdminPlacesPage() {
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Place | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [selectedCity, setSelectedCity] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");

  // Phân trang & Tìm kiếm Server-side
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);
  const [pagination, setPagination] = useState<{ page: number; limit: number; total: number; pages: number }>({
    page: 1,
    limit: 20,
    total: 0,
    pages: 1,
  });

  // Debounce tìm kiếm 350ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // Đọc query param khởi tạo khi người dùng click từ Dashboard (/admin/places?city=Phú Quốc)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const c = params.get("city");
    if (c) setSelectedCity(c);
    const cat = params.get("category");
    if (cat) setSelectedCategory(cat);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", String(limit));
      params.set("sort", "-createdAt");
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (selectedCity) params.set("city", selectedCity);
      if (selectedCategory) params.set("category", selectedCategory);

      const res = await apiFetch<{ data: Place[]; pagination?: { page: number; limit: number; total: number; pages: number } }>(
        `/destinations?${params.toString()}`,
        { signal },
      );
      setPlaces(res.data ?? []);
      if (res.pagination) {
        setPagination(res.pagination);
      }
      setLoadError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setLoadError(
        err instanceof Error ? err.message : "Không tải được danh sách địa điểm",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, limit, debouncedSearch, selectedCity, selectedCategory]);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const handleCityFilter = (cityVal: string) => {
    setSelectedCity(cityVal);
    setPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (cityVal) url.searchParams.set("city", cityVal);
      else url.searchParams.delete("city");
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleCategoryFilter = (catVal: string) => {
    setSelectedCategory(catVal);
    setPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (catVal) url.searchParams.set("category", catVal);
      else url.searchParams.delete("category");
      window.history.replaceState({}, "", url.toString());
    }
  };

  // Xuất file CSV toàn bộ dữ liệu theo bộ lọc (hỗ trợ tiếng Việt UTF-8 BOM cho Excel)
  const handleExportCSV = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("limit", "10000"); // Lấy toàn bộ theo bộ lọc hiện tại thay vì chỉ 1 trang hiển thị
      params.set("sort", "-createdAt");
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (selectedCity) params.set("city", selectedCity);
      if (selectedCategory) params.set("category", selectedCategory);

      const res = await apiFetch<{ data: Place[]; pagination?: { total: number } }>(
        `/destinations?${params.toString()}`
      );
      const allPlaces = res.data ?? [];

      if (allPlaces.length === 0) {
        flash("Không có dữ liệu phù hợp với bộ lọc để xuất file");
        return;
      }

      const headers = [
        "ID",
        "Tên địa điểm",
        "Slug",
        "Danh mục",
        "Thành phố",
        "Địa chỉ",
        "Giá trung bình (VND)",
        "Mức giá (1-4)",
        "Đánh giá",
        "Vĩ độ",
        "Kinh độ",
        "Thẻ",
      ];
      const rows = allPlaces.map((p) => [
        `"${p.id || ""}"`,
        `"${(p.name || "").replace(/"/g, '""')}"`,
        `"${(p.slug || "").replace(/"/g, '""')}"`,
        `"${p.category || ""}"`,
        `"${(p.city || "").replace(/"/g, '""')}"`,
        `"${(p.address || "").replace(/"/g, '""')}"`,
        p.avgPriceVnd ?? 0,
        p.priceLevel ?? "",
        p.rating ?? 0,
        p.latitude ?? "",
        p.longitude ?? "",
        `"${((p.tags || []).join("; ")).replace(/"/g, '""')}"`,
      ]);

      const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const filterPart = selectedCity ? `-${selectedCity.toLowerCase().replace(/\s+/g, "-")}` : "";
      const catPart = selectedCategory ? `-${selectedCategory.toLowerCase()}` : "";
      link.setAttribute("download", `danh-sach-dia-diem${filterPart}${catPart}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      flash(`Đã xuất thành công ${allPlaces.length} địa điểm ra file CSV!`);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Xuất file CSV thất bại");
    } finally {
      setExporting(false);
    }
  };

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  }

  async function handleDelete(p: Place) {
    const ok = await confirmModal({
      title: "Xác nhận xóa địa điểm",
      message: `Bạn có chắc chắn muốn xóa địa điểm "${p.name}"? Hành động này không thể hoàn tác.`,
      type: "danger",
      confirmText: "Xóa địa điểm",
      cancelText: "Hủy bỏ",
    });
    if (!ok) return;

    const prev = places;
    setPlaces((list) => list.filter((x) => x.id !== p.id));
    try {
      await apiFetch(`/destinations/${p.id}`, { method: "DELETE" });
      flash(`Đã xóa "${p.name}".`);
    } catch (err) {
      setPlaces(prev); // hoàn tác nếu API lỗi
      flash(
        err instanceof Error ? err.message : "Xóa thất bại",
      );
    }
  }

  async function handleSave(data: Place) {
    const isEdit = Boolean(editing);
    try {
      if (isEdit && editing) {
        await apiFetch(`/destinations/${editing.id}`, {
          method: "PUT",
          json: toPayload(data),
        });
      } else {
        await apiFetch("/destinations", { method: "POST", json: toPayload(data) });
      }
      setEditing(null);
      setCreating(false);
      await load();
      flash(isEdit ? "Đã cập nhật địa điểm." : "Đã thêm địa điểm mới.");
    } catch (err) {
      flash(err instanceof Error ? err.message : "Lưu thất bại");
    }
  }

  const columns: Column<Place>[] = [
    {
      key: "name",
      header: "Tên địa điểm",
      sortValue: (p) => p.name,
      render: (p) => (
        <Link
          href={`/discover/${p.slug ?? p.id}`}
          className="font-medium text-slate-900 hover:text-brand-600"
        >
          {p.name}
        </Link>
      ),
    },
    {
      key: "category",
      header: "Danh mục",
      sortValue: (p) => p.category,
      render: (p) => {
        const s = CATEGORY_STYLE[p.category] ?? FALLBACK_STYLE;
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.chip}`}
          >
            {s.label}
          </span>
        );
      },
    },
    {
      key: "city",
      header: "Thành phố",
      sortValue: (p) => p.city,
      hideOnMobile: true,
      render: (p) => <span className="text-slate-600">{p.city}</span>,
    },
    {
      key: "price",
      header: "Giá",
      align: "right",
      sortValue: (p) => p.avgPriceVnd ?? 0,
      render: (p) =>
        (p.avgPriceVnd ?? 0) === 0 ? (
          <span className="font-medium text-emerald-600">Miễn phí</span>
        ) : (
          <span className="tabular-nums text-slate-700">
            {formatVND(p.avgPriceVnd ?? 0)}
          </span>
        ),
    },
    {
      key: "rating",
      header: "Đánh giá",
      align: "right",
      sortValue: (p) => p.rating ?? 0,
      hideOnMobile: true,
      render: (p) => (
        <span className="tabular-nums text-slate-700">
          {(p.rating ?? 0).toFixed(1)}
        </span>
      ),
    },
    {
      key: "source",
      header: "Nguồn giá",
      sortValue: (p) => p.priceSource ?? "",
      hideOnMobile: true,
      render: (p) => (
        <span className="text-xs text-slate-500">
          {p.priceSource ? PRICE_SOURCE_LABEL[p.priceSource] : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-brand-600">Dữ liệu</p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            Địa điểm
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {loading ? "Đang tải…" : `${pagination.total ?? places.length} bản ghi`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={exporting}
            className="btn btn-secondary text-xs disabled:opacity-50"
            title="Xuất toàn bộ danh sách địa điểm theo bộ lọc ra file CSV Excel"
          >
            <IconDownload size={14} className={exporting ? "animate-spin" : ""} />
            {exporting ? "Đang xuất CSV..." : "Xuất CSV"}
          </button>
          <button
            onClick={() =>
              flash(
                "Nhập CSV được thực hiện ở phía máy chủ qua lệnh: npm run import:places",
              )
            }
            className="btn btn-secondary text-xs"
          >
            <IconUpload size={14} />
            Import CSV
          </button>
          <button onClick={() => setCreating(true)} className="btn btn-primary text-xs">
            <IconPlus size={15} />
            Thêm địa điểm
          </button>
        </div>
      </div>

      {/* Notice / error */}
      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800"
        >
          <IconShield size={15} />
          {notice}
        </p>
      )}
      {loadError && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800"
        >
          <IconShield size={15} />
          {loadError}
        </p>
      )}

      {/* Thanh bộ lọc thành phố & danh mục */}
      <div className="card p-4 space-y-3 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label htmlFor="admin-city-filter" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Lọc theo thành phố
              </label>
              <select
                id="admin-city-filter"
                value={selectedCity}
                onChange={(e) => handleCityFilter(e.target.value)}
                className="field !w-auto min-w-[190px] text-xs font-medium"
              >
                <option value="">Tất cả thành phố (14)</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="admin-cat-filter" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Lọc theo danh mục
              </label>
              <select
                id="admin-cat-filter"
                value={selectedCategory}
                onChange={(e) => handleCategoryFilter(e.target.value)}
                className="field !w-auto min-w-[170px] text-xs font-medium"
              >
                <option value="">Tất cả danh mục</option>
                {(["ATTRACTION", "RESTAURANT", "HOTEL", "ACTIVITY"] as const).map((c) => (
                  <option key={c} value={c}>
                    {(CATEGORY_STYLE[c] ?? FALLBACK_STYLE).label}
                  </option>
                ))}
              </select>
            </div>

            {(selectedCity || selectedCategory) && (
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => {
                    handleCityFilter("");
                    handleCategoryFilter("");
                  }}
                  className="btn btn-ghost !py-1.5 !px-3 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  Xóa lọc
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <div>
              Tổng số: <strong className="font-semibold text-slate-800">{pagination.total}</strong> địa điểm
              {selectedCity && (
                <span> tại <strong className="text-brand-600">{selectedCity}</strong></span>
              )}
              {selectedCategory && (
                <span> · <span className="font-medium">{(CATEGORY_STYLE[selectedCategory as keyof typeof CATEGORY_STYLE] ?? FALLBACK_STYLE).label}</span></span>
              )}
            </div>

            {/* Chọn số dòng mỗi trang */}
            <div className="flex items-center gap-1.5 ml-auto">
              <span>Mỗi trang:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700 font-medium"
              >
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Bảng phân trang Server-side */}
      <AdminTable
        rows={places}
        columns={columns}
        rowKey={(p) => p.id}
        searchPlaceholder="Tìm theo tên địa điểm hoặc địa chỉ đường phố…"
        searchValue={search}
        onSearchChange={(q) => setSearch(q)}
        serverSearch={true}
        loading={loading}
        pagination={{
          page: pagination.page,
          pages: pagination.pages,
          total: pagination.total,
          limit: pagination.limit,
          onPageChange: (newPage) => setPage(newPage),
        }}
        emptyTitle={loading ? "Đang tải…" : "Không tìm thấy địa điểm"}
        emptyDesc="Thử từ khóa khác hoặc xóa bộ lọc để tìm lại."
        onEdit={(p) => setEditing(p)}
        onDelete={handleDelete}
      />

      {/* Modal tạo/sửa */}
      {(creating || editing) && (
        <PlaceForm
          place={editing}
          defaultCity={selectedCity}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
          onSave={handleSave}
        />
      )}
    </div>
  );
}

/* ---------- Form modal ---------- */

function PlaceForm({
  place,
  defaultCity,
  onClose,
  onSave,
}: {
  place: Place | null;
  defaultCity?: string;
  onClose: () => void;
  onSave: (p: Place) => void;
}) {
  const isEdit = Boolean(place);
  const [saving, setSaving] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);

  const [form, setForm] = useState<Place>(
    place ?? {
      id: "",
      name: "",
      category: "ATTRACTION",
      city: defaultCity || CITIES[0],
      address: "",
      description: "",
      tags: [],
      priceLevel: 1,
      avgPriceVnd: 0,
      priceSource: "MANUAL",
      rating: 0,
    },
  );

  function set<K extends keyof Place>(key: K, value: Place[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || saving) return;
    setSaving(true);
    onSave(form);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? "Sửa địa điểm" : "Thêm địa điểm"}
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4">
          <h2 className="text-[15px] font-semibold text-slate-900">
            {isEdit ? "Sửa địa điểm" : "Thêm địa điểm"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 p-5">
          <Field label="Tên địa điểm" required>
            <input
              className="field"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              required
              placeholder="Ví dụ: Cầu Rồng"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Danh mục">
              <select
                className="field"
                value={form.category}
                onChange={(e) => set("category", e.target.value as Place["category"])}
              >
                {(["HOTEL", "RESTAURANT", "ATTRACTION", "ACTIVITY"] as const).map(
                  (c) => (
                    <option key={c} value={c}>
                      {(CATEGORY_STYLE[c] ?? FALLBACK_STYLE).label}
                    </option>
                  ),
                )}
              </select>
            </Field>

            <Field label="Thành phố">
              <input
                className="field"
                list="city-options"
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
                placeholder="Đà Nẵng"
              />
              <datalist id="city-options">
                {CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
          </div>

          <Field label="Địa chỉ">
            <input
              className="field"
              value={form.address ?? ""}
              onChange={(e) => set("address", e.target.value)}
              placeholder="Số nhà, đường"
            />
          </Field>

          <Field label="Mô tả">
            <textarea
              className="field resize-none"
              rows={3}
              value={form.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Mô tả ngắn gọn về địa điểm"
            />
          </Field>

          <div className="grid grid-cols-3 gap-4">
            <Field label="Mức giá (1-4)">
              <input
                type="number"
                min={1}
                max={4}
                className="field"
                value={form.priceLevel ?? 1}
                onChange={(e) => set("priceLevel", Number(e.target.value))}
              />
            </Field>

            <Field label="Giá (₫)">
              <input
                type="number"
                min={0}
                step={1000}
                className="field"
                value={form.avgPriceVnd ?? 0}
                onChange={(e) => set("avgPriceVnd", Number(e.target.value))}
              />
            </Field>

            <Field label="Giờ mở cửa (Opening Hours)">
              <input
                type="text"
                className="field"
                value={
                  typeof form.openingHours === "string"
                    ? form.openingHours
                    : form.openingHours
                    ? JSON.stringify(form.openingHours)
                    : ""
                }
                onChange={(e) => set("openingHours", e.target.value)}
                placeholder="Ví dụ: 07:30 - 22:00 hoặc Mở cả ngày"
              />
            </Field>
          </div>

          <Field label="Nguồn giá">
            <select
              className="field"
              value={form.priceSource ?? "MANUAL"}
              onChange={(e) =>
                set("priceSource", e.target.value as Place["priceSource"])
              }
            >
              <option value="MANUAL">Nhập tay</option>
              <option value="GOOGLE_PLACES">Google Places</option>
              <option value="GROUNDED_SEARCH">Đã xác minh (grounding)</option>
              <option value="ESTIMATED_LLM">Ước lượng (LLM)</option>
            </select>
          </Field>

          <Field label="Nhãn (cách nhau dấu phẩy)">
            <input
              className="field"
              value={(form.tags ?? []).join(", ")}
              onChange={(e) =>
                set(
                  "tags",
                  e.target.value
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                )
              }
              placeholder="check-in, miễn phí, view biển"
            />
          </Field>

          {/* Toạ độ GPS & Bộ chọn bản đồ tương tác */}
          <div className="space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <IconMap size={14} className="text-brand-600" />
                Tọa độ vị trí (GPS Coordinates)
              </span>
              <button
                type="button"
                onClick={() => setIsMapPickerOpen(true)}
                className="btn btn-secondary !py-1 !px-2.5 text-xs font-medium text-brand-700 hover:bg-brand-50 hover:text-brand-800 border-brand-200 flex items-center gap-1.5 shadow-xs"
              >
                <IconPin size={13} className="text-brand-600" />
                Chọn trên bản đồ
              </button>
            </div>

            {form.latitude != null && form.longitude != null ? (
              <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                <IconCheck size={13} className="text-emerald-600" />
                <span>
                  Đã ghim: <strong>{Number(form.latitude).toFixed(5)}</strong>, <strong>{Number(form.longitude).toFixed(5)}</strong>
                </span>
                <a
                  href={`https://www.google.com/maps?q=${form.latitude},${form.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto text-brand-600 hover:underline"
                >
                  Xem Google Maps ↗
                </a>
              </div>
            ) : (
              <p className="text-[11.5px] text-slate-500">
                Chưa có tọa độ. Bấm <strong>"Chọn trên bản đồ"</strong> để ghim vị trí hoặc tự nhập số vào 2 ô bên dưới.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 pt-0.5">
              <Field label="Vĩ độ (Latitude)">
                <input
                  type="number"
                  step="any"
                  className="field font-mono text-xs"
                  value={form.latitude ?? ""}
                  onChange={(e) =>
                    set("latitude", e.target.value === "" ? null : Number(e.target.value))
                  }
                  placeholder="16.0544"
                />
              </Field>
              <Field label="Kinh độ (Longitude)">
                <input
                  type="number"
                  step="any"
                  className="field font-mono text-xs"
                  value={form.longitude ?? ""}
                  onChange={(e) =>
                    set("longitude", e.target.value === "" ? null : Number(e.target.value))
                  }
                  placeholder="108.2022"
                />
              </Field>
            </div>
          </div>

          {/* Quản lý hình ảnh */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <label className="block text-sm font-medium text-slate-700">
              Hình ảnh địa điểm ({Array.isArray(form.images) ? form.images.length : 0})
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                id="admin-new-img-url"
                placeholder="Dán URL ảnh: https://..."
                className="field flex-1 text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const input = e.currentTarget;
                    if (input.value.trim()) {
                      const cur = Array.isArray(form.images) ? [...form.images] : [];
                      set("images", [...cur, { url: input.value.trim(), caption: "" }]);
                      input.value = "";
                    }
                  }
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const input = document.getElementById("admin-new-img-url") as HTMLInputElement | null;
                  if (input && input.value.trim()) {
                    const cur = Array.isArray(form.images) ? [...form.images] : [];
                    set("images", [...cur, { url: input.value.trim(), caption: "" }]);
                    input.value = "";
                  }
                }}
                className="btn btn-secondary text-xs shrink-0"
              >
                + Thêm URL
              </button>
              <label className="btn btn-secondary text-xs shrink-0 cursor-pointer inline-flex items-center gap-1">
                📁 Tải ảnh
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={async (e) => {
                    const files = e.target.files;
                    if (!files || files.length === 0) return;
                    const cur = Array.isArray(form.images) ? [...form.images] : [];
                    const newItems: any[] = [];
                    for (let i = 0; i < files.length; i++) {
                      if (!files[i].type.startsWith("image/")) continue;
                      const base64 = await compressImageFile(files[i]);
                      if (base64) {
                        newItems.push({
                          url: base64,
                          caption: files[i].name.replace(/\.[^/.]+$/, ""),
                        });
                      }
                    }
                    if (newItems.length > 0) {
                      set("images", [...cur, ...newItems]);
                    }
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {Array.isArray(form.images) && form.images.length > 0 && (
              <div className="grid grid-cols-3 gap-2 pt-2">
                {form.images.map((img: any, i: number) => {
                  const url = typeof img === "string" ? img : img?.url;
                  const caption = typeof img === "object" ? img?.caption : "";
                  return (
                    <div
                      key={i}
                      className="group relative h-24 rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={caption || `Ảnh ${i + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const cur = [...form.images!];
                          cur.splice(i, 1);
                          set("images", cur);
                        }}
                        className="absolute top-1 right-1 h-5 w-5 bg-slate-900/70 hover:bg-rose-600 text-white rounded-full flex items-center justify-center text-xs transition-colors shadow-sm"
                        title="Xóa ảnh"
                      >
                        ✕
                      </button>
                      {caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-slate-900/60 px-1.5 py-0.5 truncate text-[11px] text-white">
                          {caption}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Hủy
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? "Đang lưu…" : isEdit ? "Lưu thay đổi" : "Thêm địa điểm"}
          </button>
        </div>
      </form>

      {/* Modal Chọn vị trí trên bản đồ Leaflet */}
      {isMapPickerOpen && (
        <MapLocationPickerModal
          isOpen={isMapPickerOpen}
          onClose={() => setIsMapPickerOpen(false)}
          city={form.city}
          initialLat={form.latitude}
          initialLng={form.longitude}
          initialName={form.name}
          onSelectLocation={(loc) => {
            set("latitude", loc.latitude);
            set("longitude", loc.longitude);
            if (!form.address && loc.address) {
              set("address", loc.address);
            }
            setIsMapPickerOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
    </div>
  );
}
