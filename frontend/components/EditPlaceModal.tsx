"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Place, PlaceImage } from "../lib/types";
import { apiFetch, useAuth } from "../lib/auth";
import { CATEGORY_STYLE, FALLBACK_STYLE } from "./PlaceCard";
import { CITIES } from "../lib/mockPlaces";
import {
  IconPin,
  IconTag,
  IconWallet,
  IconShield,
  IconPlus,
  IconTrash,
  IconCheck,
  IconCamera,
  IconUpload,
} from "./Icons";

const PlaceDetailMap = dynamic(() => import("./PlaceDetailMap"), {
  ssr: false,
  loading: () => (
    <div className="h-48 w-full animate-pulse rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
      Đang tải bản đồ...
    </div>
  ),
});

import { compressImageFile } from "../lib/imageUtils";

export interface EditPlaceModalProps {
  place: Place;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updated: Place) => void;
}

export default function EditPlaceModal({
  place,
  isOpen,
  onClose,
  onUpdated,
}: EditPlaceModalProps) {
  if (!isOpen) return null;

  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"info" | "coords" | "images">("info");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Parse images ban đầu thành mảng chuẩn PlaceImage[]
  const initialImages: PlaceImage[] = Array.isArray(place.images)
    ? place.images.map((img: any) =>
        typeof img === "string" ? { url: img, caption: "" } : { url: img?.url || "", caption: img?.caption || "" }
      ).filter((img) => Boolean(img.url))
    : [];

  const [formData, setFormData] = useState({
    name: place.name || "",
    category: place.category || "ATTRACTION",
    city: place.city || CITIES[0],
    address: place.address || "",
    description: place.description || "",
    latitude: place.latitude != null ? String(place.latitude) : "",
    longitude: place.longitude != null ? String(place.longitude) : "",
    priceLevel: place.priceLevel ?? 1,
    avgPriceVnd: place.avgPriceVnd ?? 0,
    priceSource: place.priceSource ?? "MANUAL",
    tagsString: (place.tags ?? []).join(", "),
  });

  const [images, setImages] = useState<PlaceImage[]>(initialImages);
  const [newImageUrl, setNewImageUrl] = useState("");
  const [newImageCaption, setNewImageCaption] = useState("");

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    setImages((prev) => [...prev, { url: trimmed, caption: newImageCaption.trim() || null }]);
    setNewImageUrl("");
    setNewImageCaption("");
  };

  const [isProcessingFiles, setIsProcessingFiles] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsProcessingFiles(true);
    try {
      const newImgs: PlaceImage[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith("image/")) continue;

        const compressedBase64 = await compressImageFile(file);
        if (compressedBase64) {
          newImgs.push({
            url: compressedBase64,
            caption: file.name.replace(/\.[^/.]+$/, ""),
          });
        }
      }
      if (newImgs.length > 0) {
        setImages((prev) => [...prev, ...newImgs]);
      }
    } catch (err) {
      console.error("Lỗi xử lý tệp ảnh:", err);
      setErrorMsg("Không thể xử lý một số tệp ảnh tải lên.");
    } finally {
      setIsProcessingFiles(false);
      e.target.value = "";
    }
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSetPrimaryImage = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const target = prev[index];
      const rest = prev.filter((_, i) => i !== index);
      return [target, ...rest];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!formData.name.trim()) {
      setErrorMsg("Tên địa điểm không được để trống.");
      return;
    }

    const latNum = formData.latitude.trim() !== "" ? parseFloat(formData.latitude) : null;
    const lngNum = formData.longitude.trim() !== "" ? parseFloat(formData.longitude) : null;

    if (latNum !== null && isNaN(latNum)) {
      setErrorMsg("Vĩ độ (latitude) không hợp lệ.");
      return;
    }
    if (lngNum !== null && isNaN(lngNum)) {
      setErrorMsg("Kinh độ (longitude) không hợp lệ.");
      return;
    }

    const tags = formData.tagsString
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      name: formData.name.trim(),
      category: formData.category,
      city: formData.city.trim(),
      address: formData.address.trim() || null,
      description: formData.description.trim() || null,
      latitude: latNum,
      longitude: lngNum,
      priceLevel: formData.priceLevel,
      avgPriceVnd: formData.avgPriceVnd,
      priceSource: formData.priceSource,
      tags,
      images,
    };

    setSaving(true);
    try {
      const res = await apiFetch<{ data: Place }>(`/destinations/${place.id}`, {
        method: "PUT",
        json: payload,
      });

      onUpdated(res.data);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err instanceof Error ? err.message : "Có lỗi xảy ra khi cập nhật địa điểm."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Cập nhật thông tin điểm đến
            </h2>
            <p className="text-xs text-slate-500">
              {place.name} · {place.city}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Tabs chọn phần chỉnh sửa */}
        <div className="flex border-b border-slate-100 bg-slate-50 px-6 pt-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("info")}
            className={`border-b-2 px-4 py-2.5 transition-colors ${
              activeTab === "info"
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Thông tin chi tiết
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("images")}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition-colors ${
              activeTab === "images"
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <IconCamera size={14} />
            Hình ảnh ({images.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("coords")}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 transition-colors ${
              activeTab === "coords"
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <IconPin size={14} />
            Toạ độ GPS & Bản đồ
          </button>
        </div>

        {/* Nội dung form */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto p-6 space-y-4">
          {!user && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <div className="flex items-center gap-2">
                <IconShield size={16} className="text-amber-600 shrink-0" />
                <span>Bạn cần đăng nhập để cập nhật thông tin và thêm ảnh cho địa điểm.</span>
              </div>
              <a
                href={`/login?next=${typeof window !== "undefined" ? encodeURIComponent(window.location.pathname) : "/discover"}`}
                className="font-bold text-amber-900 underline hover:text-amber-950 shrink-0"
              >
                Đăng nhập
              </a>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          {activeTab === "info" && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên địa điểm *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="field"
                  placeholder="Ví dụ: Cầu Rồng Đà Nẵng"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Danh mục
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="field"
                  >
                    {(["ATTRACTION", "RESTAURANT", "HOTEL", "ACTIVITY"] as const).map((c) => (
                      <option key={c} value={c}>
                        {(CATEGORY_STYLE[c] ?? FALLBACK_STYLE).label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Thành phố
                  </label>
                  <input
                    type="text"
                    list="modal-city-list"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="field"
                    placeholder="Đà Nẵng"
                  />
                  <datalist id="modal-city-list">
                    {CITIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Địa chỉ
                </label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="field"
                  placeholder="Số nhà, tên đường, phường/xã"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mô tả địa điểm
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="field resize-y"
                  placeholder="Mô tả trải nghiệm, cảnh quan, ẩm thực đặc trưng..."
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mức giá (1 - 4)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={formData.priceLevel}
                    onChange={(e) => setFormData({ ...formData, priceLevel: Number(e.target.value) })}
                    className="field"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Giá trung bình (₫)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={formData.avgPriceVnd}
                    onChange={(e) => setFormData({ ...formData, avgPriceVnd: Number(e.target.value) })}
                    className="field"
                    placeholder="0 = miễn phí"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nguồn giá
                  </label>
                  <select
                    value={formData.priceSource}
                    onChange={(e) => setFormData({ ...formData, priceSource: e.target.value as any })}
                    className="field"
                  >
                    <option value="MANUAL">Nhập tay</option>
                    <option value="GOOGLE_PLACES">Google Places</option>
                    <option value="GROUNDED_SEARCH">Đã xác minh</option>
                    <option value="ESTIMATED_LLM">Ước lượng (LLM)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nhãn (Tags, cách nhau dấu phẩy)
                </label>
                <input
                  type="text"
                  value={formData.tagsString}
                  onChange={(e) => setFormData({ ...formData, tagsString: e.target.value })}
                  className="field"
                  placeholder="check-in, view biển, đồ ăn ngon, chụp ảnh..."
                />
              </div>
            </div>
          )}

          {activeTab === "images" && (
            <div className="space-y-4">
              {/* Thêm ảnh mới */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Thêm hình ảnh mới
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Dán đường dẫn ảnh (URL: https://...)"
                    className="field flex-1"
                  />
                  <input
                    type="text"
                    value={newImageCaption}
                    onChange={(e) => setNewImageCaption(e.target.value)}
                    placeholder="Chú thích ảnh (tùy chọn)"
                    className="field sm:w-48"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    disabled={!newImageUrl.trim()}
                    className="btn btn-secondary shrink-0 text-xs inline-flex items-center gap-1.5"
                  >
                    <IconPlus size={14} />
                    Thêm link
                  </button>
                </div>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="absolute bg-slate-50 px-2 text-[11px] text-slate-400">hoặc</span>
                </div>

                {/* Tải tệp lên */}
                <div>
                  <label
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors w-full ${
                      isProcessingFiles
                        ? "cursor-wait bg-slate-50 text-slate-400"
                        : "cursor-pointer hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
                    }`}
                  >
                    {isProcessingFiles ? (
                      <>
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
                        Đang nén & tối ưu ảnh...
                      </>
                    ) : (
                      <>
                        <IconUpload size={15} />
                        Tải ảnh từ máy tính (JPG, PNG, WebP)
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={isProcessingFiles}
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Danh sách ảnh hiện tại */}
              <div>
                <p className="mb-2 text-xs font-bold text-slate-700">
                  Danh sách ảnh ({images.length})
                </p>

                {images.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                    Chưa có hình ảnh nào cho địa điểm này. Hãy thêm liên kết ảnh hoặc tải ảnh lên từ máy.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {images.map((img, idx) => (
                      <div
                        key={idx}
                        className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs"
                      >
                        <div className="relative h-28 w-full">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img.url}
                            alt={img.caption || `Ảnh ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute left-2 top-2 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                              Ảnh chính
                            </span>
                          )}
                        </div>

                        <div className="p-2 bg-white">
                          <p className="truncate text-[11px] text-slate-600 font-medium" title={img.caption || "Không có chú thích"}>
                            {img.caption || `Ảnh ${idx + 1}`}
                          </p>

                          <div className="mt-1 flex items-center justify-between gap-1 border-t border-slate-100 pt-1 text-[11px]">
                            {idx !== 0 ? (
                              <button
                                type="button"
                                onClick={() => handleSetPrimaryImage(idx)}
                                className="text-brand-600 hover:underline"
                              >
                                Đặt làm bìa
                              </button>
                            ) : (
                              <span className="text-slate-400">Mặc định</span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              className="text-rose-600 hover:underline"
                            >
                              Xóa
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "coords" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4 text-xs text-brand-900 leading-relaxed">
                <p className="font-bold flex items-center gap-1.5">
                  <IconPin size={14} className="text-brand-600" />
                  Toạ độ GPS hiển thị trên bản đồ tương tác
                </p>
                <p className="mt-1 text-slate-600">
                  Nhập toạ độ thập phân chính xác của địa điểm để người dùng có thể xem vị trí trên bản đồ và nhận chỉ đường lái xe / đi bộ trực tiếp.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Vĩ độ (Latitude)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                    className="field font-mono"
                    placeholder="Ví dụ: 16.0601"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">Từ 8.0 đến 23.5 tại Việt Nam</p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kinh độ (Longitude)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                    className="field font-mono"
                    placeholder="Ví dụ: 108.2272"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">Từ 102.0 đến 110.0 tại Việt Nam</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex items-center justify-between">
                <span className="text-slate-600">
                  Gợi ý toạ độ theo thành phố {formData.city}:
                </span>
                {CITIES.includes(formData.city) && (
                  <button
                    type="button"
                    onClick={() => {
                      const sampleCoords: Record<string, [number, number]> = {
                        "Đà Nẵng": [16.0544, 108.2022],
                        "Đà Lạt": [11.9404, 108.4583],
                        "Hội An": [15.8801, 108.3380],
                        "Nha Trang": [12.2388, 109.1967],
                        "Huế": [16.4637, 107.5909],
                        "Hà Nội": [21.0285, 105.8542],
                        "TP. Hồ Chí Minh": [10.7769, 106.7009],
                      };
                      const c = sampleCoords[formData.city];
                      if (c) {
                        setFormData({
                          ...formData,
                          latitude: String(c[0]),
                          longitude: String(c[1]),
                        });
                      }
                    }}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    Điền nhanh toạ độ trung tâm
                  </button>
                )}
              </div>

              {/* Bản đồ tương tác xem trước & click chọn toạ độ */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Bản đồ tương tác (Nhấp chuột trực tiếp trên bản đồ để đặt vị trí):
                  </label>
                  <span className="text-[11px] text-brand-600 font-medium">
                    Google Maps
                  </span>
                </div>
                <PlaceDetailMap
                  place={{
                    id: place.id,
                    name: formData.name || place.name,
                    city: formData.city,
                    latitude: formData.latitude && !isNaN(parseFloat(formData.latitude)) ? parseFloat(formData.latitude) : null,
                    longitude: formData.longitude && !isNaN(parseFloat(formData.longitude)) ? parseFloat(formData.longitude) : null,
                    category: formData.category,
                  }}
                  className="h-56"
                  isPickingMode={true}
                  onPickCoordinates={(pickedLat, pickedLng) => {
                    setFormData((prev) => ({
                      ...prev,
                      latitude: String(pickedLat),
                      longitude: String(pickedLng),
                    }));
                  }}
                />
              </div>
            </div>
          )}

          {/* Footer nút hành động */}
          <div className="sticky bottom-0 -mx-6 -mb-6 mt-4 flex items-center justify-end gap-2 border-t border-slate-100 bg-white px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn btn-secondary !py-2.5 !px-4 text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || !user}
              title={!user ? "Vui lòng đăng nhập để lưu thay đổi" : undefined}
              className={`btn btn-primary !py-2.5 !px-5 text-xs inline-flex items-center gap-1.5 ${
                !user ? "opacity-60 cursor-not-allowed" : ""
              }`}
            >
              {saving ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Đang lưu...
                </>
              ) : (
                <>
                  <IconCheck size={14} />
                  Lưu thay đổi
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
