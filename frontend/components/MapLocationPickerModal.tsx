"use client";

import { useEffect, useRef, useState } from "react";
import { IconMap, IconPin, IconCheck, IconX, IconCompass } from "./Icons";

export interface MapLocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  city?: string;
  initialLat?: number | null;
  initialLng?: number | null;
  initialName?: string;
  onSelectLocation: (loc: { latitude: number; longitude: number; address?: string }) => void;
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
  "Hạ Long": [20.9505, 107.0734],
  "Cần Thơ": [10.0452, 105.7469],
};

export default function MapLocationPickerModal({
  isOpen,
  onClose,
  city,
  initialLat,
  initialLng,
  initialName,
  onSelectLocation,
}: MapLocationPickerModalProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  const [selectedLat, setSelectedLat] = useState<number | null>(initialLat ?? null);
  const [selectedLng, setSelectedLng] = useState<number | null>(initialLng ?? null);
  const [address, setAddress] = useState<string>("");
  const [loadingAddress, setLoadingAddress] = useState(false);
  const [mapStyle, setMapStyle] = useState<"streets" | "hybrid">("streets");

  // Điểm trung tâm mặc định theo thành phố hoặc toạ độ có sẵn
  const defaultCenter = (() => {
    if (typeof initialLat === "number" && typeof initialLng === "number") {
      return [initialLat, initialLng] as [number, number];
    }
    if (city && CITY_COORDINATES[city]) {
      return CITY_COORDINATES[city];
    }
    return [16.0544, 108.2022] as [number, number]; // Mặc định Đà Nẵng
  })();

  // Cập nhật khi mở modal
  useEffect(() => {
    if (isOpen) {
      setSelectedLat(initialLat ?? null);
      setSelectedLng(initialLng ?? null);
      setAddress("");
    }
  }, [isOpen, initialLat, initialLng]);

  // Đóng bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Khởi tạo bản đồ Leaflet
  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;

    let isCancelled = false;

    async function initLeaflet() {
      if (!mapContainerRef.current) return;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const L = await import("leaflet");
      if (isCancelled || !mapContainerRef.current) return;

      const center = selectedLat && selectedLng ? [selectedLat, selectedLng] : defaultCenter;
      const zoom = selectedLat && selectedLng ? 16 : 13;

      const map = L.map(mapContainerRef.current, {
        center: center as [number, number],
        zoom,
        zoomControl: false,
      });

      L.control.zoom({ position: "topright" }).addTo(map);

      // Tile layer Google Maps tiếng Việt sắc nét
      const tileUrl =
        mapStyle === "streets"
          ? "https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
          : "https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}";

      L.tileLayer(tileUrl, {
        maxZoom: 20,
        subdomains: ["mt0", "mt1", "mt2", "mt3"],
        attribution: "&copy; Google Maps",
      }).addTo(map);

      mapInstanceRef.current = map;

      // Marker custom icon
      const createCustomIcon = (label?: string) => {
        return L.divIcon({
          className: "custom-location-picker-marker",
          html: `
            <div style="display:flex; flex-direction:column; align-items:center; transform:translate(-50%, -100%);">
              <div style="background-color:#4f46e5; width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 8px 16px rgba(79,70,229,0.4); border:3px solid #ffffff; position:relative;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
              </div>
              <div style="width:0; height:0; border-left:6px solid transparent; border-right:6px solid transparent; border-top:8px solid #4f46e5; margin-top:-2px;"></div>
              <div style="background:rgba(15,23,42,0.9); backdrop-filter:blur(4px); color:white; padding:2px 8px; border-radius:10px; font-size:11px; font-weight:600; white-space:nowrap; margin-top:3px; box-shadow:0 2px 4px rgba(0,0,0,0.25);">
                ${label || "Vị trí đã chọn"}
              </div>
            </div>
          `,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
      };

      // Đặt marker nếu đã có toạ độ ban đầu
      if (selectedLat && selectedLng) {
        const marker = L.marker([selectedLat, selectedLng], {
          icon: createCustomIcon(initialName || "Vị trí đã ghim"),
          draggable: true,
        }).addTo(map);

        marker.on("dragend", (e: any) => {
          const pos = e.target.getLatLng();
          handleCoordsPicked(pos.lat, pos.lng);
        });

        markerRef.current = marker;
      }

      // Xử lý khi người dùng click vào bản đồ
      map.on("click", (e: any) => {
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        handleCoordsPicked(lat, lng);

        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else {
          const marker = L.marker([lat, lng], {
            icon: createCustomIcon(initialName || "Vị trí đã chọn"),
            draggable: true,
          }).addTo(map);

          marker.on("dragend", (evt: any) => {
            const pos = evt.target.getLatLng();
            handleCoordsPicked(pos.lat, pos.lng);
          });

          markerRef.current = marker;
        }
      });

      // Fix kích thước hiển thị của Leaflet khi modal vừa mở
      setTimeout(() => {
        if (!isCancelled && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 200);
    }

    initLeaflet();

    return () => {
      isCancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isOpen, mapStyle]);

  // Xử lý khi chọn toạ độ và tìm kiếm địa chỉ đảo (reverse geocode)
  const handleCoordsPicked = async (lat: number, lng: number) => {
    setSelectedLat(lat);
    setSelectedLng(lng);
    setLoadingAddress(true);

    try {
      // Gọi OpenStreetMap Nominatim reverse geocode (nhẹ, miễn phí, hỗ trợ tiếng Việt)
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          signal: ctrl.signal,
          headers: {
            "Accept-Language": "vi,en",
          },
        }
      );
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        if (data?.display_name) {
          // Lấy phần địa chỉ ngắn gọn
          const parts = data.display_name.split(", ").slice(0, 4).join(", ");
          setAddress(parts || data.display_name);
        }
      }
    } catch {
      // Bỏ qua lỗi reverse geocode, vẫn giữ toạ độ
    } finally {
      setLoadingAddress(false);
    }
  };

  const handleConfirm = () => {
    if (selectedLat == null || selectedLng == null) return;
    onSelectLocation({
      latitude: selectedLat,
      longitude: selectedLng,
      address: address || undefined,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="relative flex flex-col w-full max-w-3xl h-[85vh] max-h-[640px] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 bg-slate-50/80">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
              <IconPin size={18} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Chọn vị trí trực tiếp trên bản đồ
              </h3>
              <p className="text-[11px] text-slate-500">
                Nhấp chuột vào bất kỳ điểm nào trên bản đồ để ghim vị trí quán hoặc hoạt động.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Chuyển kiểu bản đồ */}
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMapStyle("streets")}
                className={`rounded-md px-2.5 py-1 text-[11px] transition-colors ${
                  mapStyle === "streets" ? "bg-brand-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Đường phố
              </button>
              <button
                type="button"
                onClick={() => setMapStyle("hybrid")}
                className={`rounded-md px-2.5 py-1 text-[11px] transition-colors ${
                  mapStyle === "hybrid" ? "bg-brand-600 text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Vệ tinh
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors"
              aria-label="Đóng"
            >
              <IconX size={18} />
            </button>
          </div>
        </div>

        {/* Thanh chọn nhanh thành phố */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-white px-4 py-2 text-xs no-scrollbar">
          <span className="text-[11px] font-semibold text-slate-400 shrink-0">Đi tới:</span>
          {Object.entries(CITY_COORDINATES).slice(0, 9).map(([cName, coords]) => (
            <button
              key={cName}
              type="button"
              onClick={() => {
                if (mapInstanceRef.current) {
                  mapInstanceRef.current.flyTo(coords, 14);
                }
              }}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium shrink-0 transition-colors ${
                city === cName
                  ? "bg-brand-100 text-brand-800 font-bold border border-brand-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cName}
            </button>
          ))}
        </div>

        {/* Khu vực Bản đồ Leaflet */}
        <div className="relative flex-1 bg-slate-100">
          <div ref={mapContainerRef} className="h-full w-full" />

          {/* Hint Overlay khi chưa chọn */}
          {!selectedLat && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[400] pointer-events-none rounded-full bg-slate-900/80 px-4 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-xs flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
              Nhấp chuột vào vị trí bất kỳ để đặt ghim
            </div>
          )}
        </div>

        {/* Footer hiển thị toạ độ & nút xác nhận */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white p-3.5 sm:px-5">
          <div className="min-w-0 flex-1">
            {selectedLat && selectedLng ? (
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1">
                    <IconPin size={13} className="text-brand-600" />
                    Đã chọn tọa độ:
                  </span>
                  <span className="font-mono text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                    {selectedLat.toFixed(6)}, {selectedLng.toFixed(6)}
                  </span>
                </div>
                {loadingAddress ? (
                  <p className="text-[11px] text-slate-400 animate-pulse">Đang định vị địa chỉ...</p>
                ) : address ? (
                  <p className="text-[11px] text-slate-600 truncate max-w-md" title={address}>
                    📍 {address}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">
                Chưa có điểm nào được ghim trên bản đồ. Bạn hãy nhấp chuột vào bản đồ phía trên.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={selectedLat == null || selectedLng == null}
              onClick={handleConfirm}
              className="btn btn-primary !py-1.5 !px-4 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              <IconCheck size={14} />
              Dùng vị trí này
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
