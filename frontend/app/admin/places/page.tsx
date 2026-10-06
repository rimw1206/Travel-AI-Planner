"use client";

import { useState } from "react";
import Link from "next/link";
import AdminTable, { type Column } from "../../../components/AdminTable";
import {
  IconPlus,
  IconDatabase,
  IconUpload,
  IconShield,
  IconEdit,
} from "../../../components/Icons";
import { MOCK_PLACES, CITIES } from "../../../lib/mockPlaces";
import { CATEGORY_STYLE, FALLBACK_STYLE, PRICE_SOURCE_LABEL } from "../../../components/PlaceCard";
import { formatVND } from "../../../lib/format";
import type { Place } from "../../../lib/types";

/**
 * Quản lý địa điểm — /admin/places
 *
 * CRUD khớp `GET/POST/PUT/DELETE /api/destinations`
 * (xem placeController.ts: listPlaces, createPlace, updatePlace, deletePlace).
 * Hiện chạy trên mock; khi nối thật chỉ cần thay `rows` bằng fetch.
 */

export default function AdminPlacesPage() {
  const [places, setPlaces] = useState<Place[]>(MOCK_PLACES);
  const [editing, setEditing] = useState<Place | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  }

  function handleDelete(p: Place) {
    if (!window.confirm(`Xóa địa điểm "${p.name}"? Hành động không hoàn tác.`))
      return;
    setPlaces((prev) => prev.filter((x) => x.id !== p.id));
    flash(`Đã xóa "${p.name}" (mock — chưa gọi DELETE /api/destinations).`);
  }

  function handleSave(data: Place) {
    setPlaces((prev) => {
      const exists = prev.some((p) => p.id === data.id);
      return exists
        ? prev.map((p) => (p.id === data.id ? data : p))
        : [data, ...prev];
    });
    setEditing(null);
    setCreating(false);
    flash("Đã lưu (mock).");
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
            {places.length} bản ghi · model{" "}
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px]">
              Place
            </code>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => flash("Import CSV — cần backend script.")} className="btn btn-secondary">
            <IconUpload size={15} />
            Import CSV
          </button>
          <button onClick={() => setCreating(true)} className="btn btn-primary">
            <IconPlus size={16} />
            Thêm địa điểm
          </button>
        </div>
      </div>

      {/* Notice */}
      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800"
        >
          <IconShield size={15} />
          {notice}
        </p>
      )}

      {/* Bảng */}
      <AdminTable
        rows={places}
        columns={columns}
        rowKey={(p) => p.id}
        searchPlaceholder="Tìm theo tên, thành phố…"
        searchFn={(p, q) =>
          p.name.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        }
        emptyTitle="Không tìm thấy địa điểm"
        emptyDesc="Thử từ khóa khác hoặc thêm địa điểm mới."
        onEdit={(p) => setEditing(p)}
        onDelete={handleDelete}
        footer={
          <span className="flex items-center gap-1.5">
            <IconDatabase size={12} />
            Ghi nhận qua POST / PUT / DELETE{" "}
            <code className="rounded bg-slate-200/70 px-1 font-mono text-[11px]">
              /api/destinations
            </code>
          </span>
        }
      />

      {/* Ghi chú */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <p className="eyebrow flex items-center gap-1.5 text-slate-400">
          <IconEdit size={12} /> Về script nạp dữ liệu
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
          Backend đã có sẵn{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
            npm run import:places
          </code>{" "}
          (CSV) và{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
            npm run import:google
          </code>{" "}
          (Google Places). Nút Import CSV ở trên cần nối với script này thay vì
          chỉ hiển thị thông báo.
        </p>
      </div>

      {/* Modal tạo/sửa */}
      {(creating || editing) && (
        <PlaceForm
          place={editing}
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
  onClose,
  onSave,
}: {
  place: Place | null;
  onClose: () => void;
  onSave: (p: Place) => void;
}) {
  const isEdit = Boolean(place);

  const [form, setForm] = useState<Place>(
    place ?? {
      id: `pl-${Date.now()}`,
      name: "",
      category: "ATTRACTION",
      city: CITIES[0],
      address: "",
      description: "",
      tags: [],
      priceLevel: 1,
      avgPriceVnd: 0,
      priceSource: "MANUAL",
      rating: 0,
      reviewCount: 0,
      popularity: 50,
      slug: "",
    },
  );

  function set<K extends keyof Place>(key: K, value: Place[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;

    const slug =
      form.slug ||
      form.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

    onSave({ ...form, slug });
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
            className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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
              <select
                className="field"
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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

            <Field label="Đánh giá">
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                className="field"
                value={form.rating ?? 0}
                onChange={(e) => set("rating", Number(e.target.value))}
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
        </div>

        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Hủy
          </button>
          <button type="submit" className="btn btn-primary">
            {isEdit ? "Lưu thay đổi" : "Thêm địa điểm"}
          </button>
        </div>
      </form>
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
