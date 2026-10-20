"use client";

import { useState } from "react";
import type { PlaceImage } from "../lib/types";
import { IconCamera, IconArrowLeft, IconArrowRight } from "./Icons";

export interface PlaceImageGalleryProps {
  images?: Array<PlaceImage | string> | null;
  placeName: string;
  categoryLabel?: string;
  categoryChip?: string;
}

export default function PlaceImageGallery({
  images,
  placeName,
  categoryLabel,
  categoryChip,
}: PlaceImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Chuẩn hóa danh sách ảnh
  const normalized: PlaceImage[] = Array.isArray(images)
    ? images
        .map((img: any): PlaceImage => {
          if (typeof img === "string") {
            return { url: img, caption: "" };
          }
          return {
            url: img?.url || "",
            caption: img?.caption || "",
          };
        })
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
      <div className="relative flex min-h-[160px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100/70 p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200">
          <IconCamera size={20} />
        </div>
        <p className="mt-2.5 text-xs font-medium text-slate-500">
          Chưa có hình ảnh cho {placeName}
        </p>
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
            {categoryLabel ? (
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold backdrop-blur-md ${categoryChip || "bg-white/90 text-slate-800"}`}>
                {categoryLabel}
              </span>
            ) : <span />}

            <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
              📷 {activeIndex + 1} / {normalized.length}
            </span>
          </div>

          {/* Chú thích ảnh ở góc dưới nếu có */}
          {currentImage?.caption && (
            <div className="absolute bottom-4 left-4 right-4 text-white">
              <p className="truncate text-xs sm:text-sm font-medium drop-shadow-md">
                {currentImage.caption}
              </p>
            </div>
          )}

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
          <div className="scrollbar-slim flex items-center gap-2 overflow-x-auto bg-slate-900/95 p-2.5">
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

      {/* Lightbox xem ảnh toàn màn hình */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-md animate-fade-in"
          onClick={() => setLightboxOpen(false)}
        >
          {/* Header Lightbox */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white z-10 pointer-events-none">
            <span className="font-semibold text-sm pointer-events-auto">{placeName}</span>
            <div className="flex items-center gap-3 pointer-events-auto">
              <span className="text-xs text-slate-400">
                {activeIndex + 1} / {normalized.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Vùng hiển thị ảnh */}
          <div
            className="relative flex max-h-[85vh] max-w-5xl items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentImage?.url}
              alt={currentImage?.caption || placeName}
              className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
            />

            {normalized.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prevImage}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors"
                >
                  <IconArrowLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={nextImage}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors"
                >
                  <IconArrowRight size={20} />
                </button>
              </>
            )}
          </div>

          {/* Footer Lightbox chú thích nếu có */}
          {currentImage?.caption && (
            <div className="absolute bottom-4 inset-x-4 text-center">
              <span className="inline-block max-w-lg rounded-xl bg-black/75 px-4 py-2 text-xs text-slate-200 backdrop-blur-md">
                {currentImage.caption}
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
