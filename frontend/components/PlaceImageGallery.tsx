"use client";

import { useState } from "react";
import type { PlaceImage } from "../lib/types";
import { IconCamera, IconPlus, IconArrowLeft, IconArrowRight } from "./Icons";

export interface PlaceImageGalleryProps {
  images?: Array<PlaceImage | string> | null;
  placeName: string;
  categoryLabel?: string;
  categoryChip?: string;
  onAddPhotoClick?: () => void;
}

export default function PlaceImageGallery({
  images,
  placeName,
  categoryLabel,
  categoryChip,
  onAddPhotoClick,
}: PlaceImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Chuẩn hóa danh sách ảnh
  const normalized: PlaceImage[] = Array.isArray(images)
    ? images
        .map((img: any) =>
          typeof img === "string" ? { url: img, caption: "" } : { url: img?.url || "", caption: img?.caption || "" }
        )
        .filter((img) => Boolean(img.url))
    : [];

  const hasImages = normalized.length > 0;
  const currentImage = hasImages ? normalized[activeIndex] || normalized[0] : null;

  const nextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % normalized.length);
  };

  const prevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + normalized.length) % normalized.length);
  };

  if (!hasImages) {
    return (
      <div className="relative flex min-h-[180px] sm:min-h-[220px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200/80 p-6 text-center shadow-xs">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200/80">
          <IconCamera size={24} />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-700">
          Chưa có hình ảnh nào cho {placeName}
        </p>
        <p className="mt-1 text-xs text-slate-500 max-w-sm">
          Đóng góp hình ảnh đẹp để giúp cộng đồng du lịch có trải nghiệm trực quan hơn.
        </p>
        {onAddPhotoClick && (
          <button
            type="button"
            onClick={onAddPhotoClick}
            className="btn btn-secondary mt-3.5 !py-2 !px-4 text-xs inline-flex items-center gap-1.5"
          >
            <IconPlus size={14} />
            Thêm hình ảnh địa điểm
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-md">
        {/* Khung ảnh chính */}
        <div
          className="relative h-64 sm:h-80 md:h-96 w-full cursor-pointer overflow-hidden group"
          onClick={() => setLightboxOpen(true)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentImage?.url}
            alt={currentImage?.caption || placeName}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-102"
          />

          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-black/20" />

          {/* Badges trên ảnh */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
            {categoryLabel && (
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md ${categoryChip || "bg-white/90 text-slate-800"}`}>
                {categoryLabel}
              </span>
            )}
            <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
              📷 {activeIndex + 1} / {normalized.length}
            </span>
          </div>

          {/* Chú thích ảnh & nút thêm ảnh ở góc dưới */}
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 text-white">
            <div className="min-w-0 flex-1">
              {currentImage?.caption ? (
                <p className="truncate text-xs sm:text-sm font-medium drop-shadow-md">
                  {currentImage.caption}
                </p>
              ) : (
                <p className="truncate text-xs sm:text-sm font-medium drop-shadow-md text-slate-200">
                  {placeName}
                </p>
              )}
              <span className="text-[11px] text-slate-300 drop-shadow-xs">Nhấp để xem toàn màn hình</span>
            </div>

            {onAddPhotoClick && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddPhotoClick();
                }}
                className="shrink-0 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-white transition-colors flex items-center gap-1 shadow-sm"
              >
                <IconPlus size={13} />
                Thêm ảnh
              </button>
            )}
          </div>

          {/* Nút lướt ảnh trái / phải */}
          {normalized.length > 1 && (
            <>
              <button
                type="button"
                onClick={prevImage}
                aria-label="Ảnh trước"
                className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/60 text-white backdrop-blur-md opacity-80 hover:opacity-100 hover:bg-slate-900/90 transition-all"
              >
                <IconArrowLeft size={16} />
              </button>
              <button
                type="button"
                onClick={nextImage}
                aria-label="Ảnh kế tiếp"
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/60 text-white backdrop-blur-md opacity-80 hover:opacity-100 hover:bg-slate-900/90 transition-all"
              >
                <IconArrowRight size={16} />
              </button>
            </>
          )}
        </div>

        {/* Dải thumbnail bên dưới */}
        {normalized.length > 1 && (
          <div className="scrollbar-slim flex items-center gap-2 overflow-x-auto bg-slate-900/90 p-2.5">
            {normalized.map((img, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg transition-all ${
                  activeIndex === idx
                    ? "ring-2 ring-brand-400 scale-102 opacity-100"
                    : "opacity-60 hover:opacity-90"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.caption || `Thumbnail ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox xem toàn màn hình */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-md animate-fade-in"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            ✕
          </button>

          <div
            className="relative flex flex-col items-center max-w-5xl max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentImage?.url}
              alt={currentImage?.caption || placeName}
              className="max-h-[80vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
            {currentImage?.caption && (
              <p className="mt-3 text-sm font-medium text-slate-200">
                {currentImage.caption}
              </p>
            )}
            <span className="mt-1 text-xs text-slate-400">
              Ảnh {activeIndex + 1} trên {normalized.length}
            </span>

            {normalized.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prevImage}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
                >
                  <IconArrowLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={nextImage}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
                >
                  <IconArrowRight size={20} />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
