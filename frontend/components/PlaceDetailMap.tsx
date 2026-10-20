"use client";

import { useEffect, useRef, useState } from "react";
import { IconPin, IconCompass, IconLink, IconCheck } from "./Icons";

export interface PlaceDetailMapProps {
  place: {
    id: string;
    name: string;
    city: string;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    category?: string;
  };
  className?: string;
  onPickCoordinates?: (lat: number, lng: number) => void;
  isPickingMode?: boolean;
}

const CITY_COORDINATES: Record<string, [number, number]> = {
  "Đà Nẵng": [16.0544, 108.2022],
  "Đà Lạt": [11.9404, 108.4583],
  "Hội An": [15.8801, 108.3380],
  "Nha Trang": [12.2388, 109.1967],
  "Huế": [16.4637, 107.5909],
  "Hà Nội": [21.0285, 105.8542],
  "TP. Hồ Chí Minh": [10.7769, 106.7009],
  "Hồ Chí Minh": [10.7769, 106.7009],
  "Phú Quốc": [10.2899, 103.9840],
  "Sa Pa": [22.3364, 103.8438],
  "Sapa": [22.3364, 103.8438],
  "Quy Nhơn": [13.7820, 109.2194],
  "Vũng Tàu": [10.3460, 107.0843],
  "Ninh Bình": [20.2506, 105.9745],
};

const CATEGORY_COLORS: Record<string, string> = {
  HOTEL: "#8b5cf6",
  RESTAURANT: "#ea580c",
  ATTRACTION: "#0284c7",
  ACTIVITY: "#059669",
};

/**
 * Tạo Tile Layer tương tự MapView trong phần tạo lịch trình:
 * Sử dụng Google Maps Tiles trực tiếp (không yêu cầu API key, hiển thị tên đường và địa danh tiếng Việt chuẩn xác nhất).
 */
function createTileLayer(L: any, style: "streets" | "hybrid" | "esri") {
  if (style === "streets") {
    return L.tileLayer("https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
      maxZoom: 20,
      subdomains: ["mt0", "mt1", "mt2", "mt3"],
      attribution: "&copy; Google Maps",
    });
  } else if (style === "hybrid") {
    return L.tileLayer("https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
      maxZoom: 20,
      subdomains: ["mt0", "mt1", "mt2", "mt3"],
      attribution: "&copy; Google Maps",
    });
  } else {
    return L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri &mdash; Source: Esri",
      }
    );
  }
}

export default function PlaceDetailMap({
  place,
  className = "h-64 sm:h-72",
  onPickCoordinates,
  isPickingMode = false,
}: PlaceDetailMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);

  const [mapStyle, setMapStyle] = useState<"streets" | "hybrid">("streets");
  const [copied, setCopied] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);

  const hasCoords =
    typeof place.latitude === "number" &&
    typeof place.longitude === "number" &&
    !isNaN(place.latitude) &&
    !isNaN(place.longitude);

  const lat = hasCoords ? place.latitude! : (CITY_COORDINATES[place.city]?.[0] ?? 16.0544);
  const lng = hasCoords ? place.longitude! : (CITY_COORDINATES[place.city]?.[1] ?? 108.2022);

  // 1. Khởi tạo bản đồ Leaflet
  useEffect(() => {
    let isCancelled = false;

    async function initMap() {
      if (typeof window === "undefined" || !mapContainerRef.current) return;
      if (mapInstanceRef.current) return;

      const L = await import("leaflet");
      if (isCancelled || !mapContainerRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: [lat, lng],
        zoom: hasCoords ? 15 : 12,
        zoomControl: false,
      });

      L.control.zoom({ position: "topright" }).addTo(map);

      // Thêm tile layer mặc định từ Google Maps (như phần tạo lịch trình)
      const initialLayer = createTileLayer(L, mapStyle);
      initialLayer.addTo(map);
      tileLayerRef.current = initialLayer;

      mapInstanceRef.current = map;
      setMapLoaded(true);

      // Thêm marker nếu có toạ độ
      if (hasCoords) {
        const pinColor = CATEGORY_COLORS[place.category ?? "ATTRACTION"] || "#4f46e5";
        const customIcon = L.divIcon({
          className: "custom-leaflet-marker",
          html: `
            <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%); cursor:pointer;">
              <div style="background-color:${pinColor}; width:38px; height:38px; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 10px 15px -3px rgba(0,0,0,0.3); border:3px solid #ffffff; position:relative;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
              </div>
              <div style="width:0; height:0; border-left:6px solid transparent; border-right:6px solid transparent; border-top:8px solid ${pinColor}; margin-top:-2px;"></div>
              <div style="background:rgba(15,23,42,0.85); backdrop-filter:blur(4px); color:white; padding:2px 8px; border-radius:12px; font-size:11px; font-weight:600; white-space:nowrap; margin-top:3px; box-shadow:0 2px 4px rgba(0,0,0,0.2);">
                ${place.name}
              </div>
            </div>
          `,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
        marker.bindPopup(`
          <div style="min-width:200px; font-family:sans-serif; padding:4px 0;">
            <div style="font-weight:700; font-size:14px; color:#0f172a; margin-bottom:4px;">${place.name}</div>
            <div style="font-size:12px; color:#64748b; margin-bottom:8px;">${place.address || place.city}</div>
            <div style="font-size:11px; font-family:monospace; color:#94a3b8; margin-bottom:10px;">${lat.toFixed(5)}, ${lng.toFixed(5)}</div>
            <a href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}" target="_blank" rel="noopener noreferrer" style="display:inline-flex; align-items:center; gap:4px; font-size:12px; font-weight:600; color:#4f46e5; text-decoration:none;">
              Chỉ đường trên Google Maps →
            </a>
          </div>
        `);
        markerRef.current = marker;
      }

      // Xử lý sự kiện click bản đồ để chọn toạ độ mới (nếu có handler)
      map.on("click", (e: any) => {
        if (onPickCoordinates) {
          const clickedLat = Number(e.latlng.lat.toFixed(6));
          const clickedLng = Number(e.latlng.lng.toFixed(6));
          onPickCoordinates(clickedLat, clickedLng);

          if (markerRef.current) {
            markerRef.current.setLatLng([clickedLat, clickedLng]);
          } else {
            const marker = L.marker([clickedLat, clickedLng]).addTo(map);
            markerRef.current = marker;
          }
        }
      });

      setTimeout(() => {
        if (!isCancelled && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 200);
    }

    initMap();

    return () => {
      isCancelled = true;
      if (mapInstanceRef.current) {
        if (tileLayerRef.current) {
          mapInstanceRef.current.removeLayer(tileLayerRef.current);
          tileLayerRef.current = null;
        }
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, [lat, lng, hasCoords, place.name, place.address, place.city, place.category, onPickCoordinates]);

  // 2. Chuyển đổi kiểu bản đồ (Đường phố / Vệ tinh) mượt mà không load lại map
  useEffect(() => {
    let isCancelled = false;
    async function switchStyle() {
      if (!mapInstanceRef.current) return;
      const L = await import("leaflet");
      if (isCancelled || !mapInstanceRef.current) return;

      if (tileLayerRef.current) {
        mapInstanceRef.current.removeLayer(tileLayerRef.current);
      }
      const newLayer = createTileLayer(L, mapStyle);
      newLayer.addTo(mapInstanceRef.current);
      if (typeof newLayer.bringToBack === "function") {
        newLayer.bringToBack();
      }
      tileLayerRef.current = newLayer;
    }
    switchStyle();
    return () => {
      isCancelled = true;
    };
  }, [mapStyle]);

  // 3. Cập nhật vị trí marker khi props toạ độ thay đổi
  useEffect(() => {
    if (mapInstanceRef.current && hasCoords) {
      mapInstanceRef.current.setView([lat, lng], 15);
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      }
    }
  }, [lat, lng, hasCoords]);

  const copyCoords = () => {
    if (!hasCoords) return;
    navigator.clipboard
      ?.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm">
      {/* Nút chuyển đổi kiểu bản đồ (Đường phố / Vệ tinh) */}
      <div className="absolute top-2 left-2 z-10 flex items-center rounded-lg border border-slate-200/80 bg-white/90 p-0.5 text-[11px] font-medium shadow-sm backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setMapStyle("streets")}
          className={`rounded px-2 py-0.5 transition-all ${
            mapStyle === "streets"
              ? "bg-brand-600 font-semibold text-white shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
          title="Bản đồ đường phố Google Maps (tiếng Việt, không cần API key)"
        >
          🗺️ Đường phố
        </button>
        <button
          type="button"
          onClick={() => setMapStyle("hybrid")}
          className={`rounded px-2 py-0.5 transition-all ${
            mapStyle === "hybrid"
              ? "bg-brand-600 font-semibold text-white shadow-2xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
          title="Bản đồ ảnh vệ tinh Google Maps"
        >
          🛰️ Vệ tinh
        </button>
      </div>

      <div ref={mapContainerRef} className={`w-full ${className} z-0`} />

      {!hasCoords && (
        <div className="absolute inset-x-3 bottom-12 z-10 rounded-lg border border-amber-200 bg-amber-50/95 p-2.5 text-xs text-amber-900 shadow-sm backdrop-blur-sm">
          <p className="font-semibold">Toạ độ chi tiết chưa được cập nhật</p>
          <p className="mt-0.5 text-[11px] text-amber-800">
            Đang hiển thị vị trí trung tâm {place.city}. Bạn có thể cập nhật toạ độ GPS chính xác trong phần Chỉnh sửa.
          </p>
        </div>
      )}

      {isPickingMode && (
        <div className="absolute inset-x-3 bottom-12 z-10 flex items-center justify-between rounded-lg border border-brand-200 bg-white/95 px-3 py-2 text-xs text-brand-900 shadow-md backdrop-blur-sm">
          <span>📍 Nhấp chuột trên bản đồ để chọn toạ độ mới</span>
        </div>
      )}

      {/* Thanh công cụ chân bản đồ */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          {hasCoords ? (
            <button
              type="button"
              onClick={copyCoords}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-brand-600 transition-colors"
              title="Nhấp để sao chép toạ độ"
            >
              {copied ? (
                <>
                  <IconCheck size={12} className="text-emerald-600" />
                  <span className="text-emerald-600 font-semibold">Đã chép toạ độ</span>
                </>
              ) : (
                <>
                  <IconPin size={12} className="text-slate-400" />
                  <span>{lat.toFixed(4)}, {lng.toFixed(4)}</span>
                </>
              )}
            </button>
          ) : (
            <span className="text-slate-400 text-[11px]">Trung tâm {place.city}</span>
          )}
        </div>

        {hasCoords && (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            <IconCompass size={13} />
            Chỉ đường Google Maps
            <IconLink size={11} className="text-brand-400" />
          </a>
        )}
      </div>
    </div>
  );
}
