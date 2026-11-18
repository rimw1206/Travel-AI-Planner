"use client";

import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import type { DayPlan, Activity } from "../lib/types";
import { formatVND } from "../lib/format";
import { apiFetch } from "../lib/auth";
import { TYPE_STYLE, DEFAULT_TYPE_STYLE } from "./ItineraryTimeline";
import { getPlaceDiscoverUrl } from "../lib/routeUtils";
import { IconMap, IconPin, IconRoute, IconSparkles } from "./Icons";

/**
 * Bản đồ tương tác sử dụng Leaflet và VietMap Routing API.
 * - Render bản đồ nền chi tiết với CartoDB Voyager tile layer (tên đường và địa danh tiếng Việt).
 * - Tích hợp VietMap Directions (`POST /api/map/directions`) để tính toán tuyến đường xe máy / ô tô,
 *   tổng khoảng cách (km), thời gian di chuyển, và ước tính chi phí.
 * - Fallback vẽ lộ trình thẳng nét đứt nếu chạm giới hạn API hoặc lỗi kết nối.
 * - Cho phép lọc theo ngày ("Tất cả", "Ngày 1", "Ngày 2"...) và đổi phương tiện (Ô tô / Xe máy).
 * - Danh sách điểm dừng bên dưới bản đồ hỗ trợ tương tác bay đến (flyTo) và mở popup.
 */

export interface MapViewProps {
  days?: DayPlan[];
  city?: string;
  isVisible?: boolean;
}

interface VietMapRouteData {
  distance: number;
  distanceKm: string;
  duration: number;
  durationMinutes: number;
  geometry?: {
    type: string;
    coordinates: [number, number][]; // [lng, lat]
  };
  instructions?: any[];
  costEstimate?: {
    vehicle: string;
    distanceKm: number;
    estimatedCost: number;
    currency: string;
    note?: string;
  };
}

interface MappedPoint {
  id: string;
  order: number;
  dayIndex: number;
  title: string;
  placeId?: string | null;
  description?: string;
  time: string;
  type: string;
  costVnd?: number;
  lat: number;
  lng: number;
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

const CATEGORY_COLORS: Record<string, string> = {
  HOTEL: "#8b5cf6", // tím
  RESTAURANT: "#ea580c", // cam đậm
  FOOD: "#ea580c", // cam đậm
  ATTRACTION: "#0284c7", // xanh dương
  ACTIVITY: "#059669", // xanh lục
  TRANSPORT: "#475569", // xám slate
};

/** Tính khoảng cách Haversine (km) dùng làm fallback khi VietMap API không khả dụng */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function createTileLayer(L: any, style: "streets" | "hybrid" | "esri") {
  if (style === "streets") {
    // Google Maps Đường phố: miễn phí, sắc nét, tiếng Việt đầy đủ và cập nhật nhất tại Việt Nam
    return L.tileLayer("https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
      maxZoom: 20,
      subdomains: ["mt0", "mt1", "mt2", "mt3"],
      attribution: "&copy; Google Maps",
    });
  } else if (style === "hybrid") {
    // Google Maps Vệ tinh kết hợp nhãn đường phố
    return L.tileLayer("https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
      maxZoom: 20,
      subdomains: ["mt0", "mt1", "mt2", "mt3"],
      attribution: "&copy; Google Maps",
    });
  } else {
    // Esri World Street Map GIS
    return L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri &mdash; Source: Esri",
      }
    );
  }
}

export default function MapView({ days, city, isVisible = true }: MapViewProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const routeLayerRef = useRef<any>(null);
  const markersMapRef = useRef<Map<string, any>>(new Map());

  const [mapStyle, setMapStyle] = useState<"streets" | "hybrid" | "esri">("streets");
  const tileLayerRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState<boolean>(false);
  const [cityPlaces, setCityPlaces] = useState<
    Array<{ id?: string; name: string; slug?: string | null; latitude: number; longitude: number }>
  >([]);
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");
  const [vehicle, setVehicle] = useState<"car" | "bike">("car");
  const [routeData, setRouteData] = useState<VietMapRouteData | null>(null);
  const [isRouting, setIsRouting] = useState<boolean>(false);
  const [routeSource, setRouteSource] = useState<"vietmap" | "fallback" | null>(null);
  const [activePointId, setActivePointId] = useState<string | null>(null);

  // Khi chuyển từ ẩn sang hiện (tab "map" active), gọi invalidateSize để vẽ đúng tỷ lệ
  useEffect(() => {
    if (isVisible && mapInstanceRef.current) {
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 120);
    }
  }, [isVisible]);

  // Tự động tải danh sách địa điểm theo thành phố để bù toạ độ GPS nếu có hoạt động bị thiếu
  useEffect(() => {
    if (!city) return;
    let cancelled = false;
    apiFetch<{
      data: Array<{ id?: string; name: string; slug?: string | null; latitude: number; longitude: number }>;
    }>(`/destinations?city=${encodeURIComponent(city)}&limit=100`)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data)) {
          setCityPlaces(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [city]);

  // Danh sách các ngày trong lịch trình
  const dayIndices = useMemo(() => {
    if (!days || days.length === 0) return [];
    return days.map((d) => d.dayIndex);
  }, [days]);

  // Trích xuất các điểm dừng có toạ độ hợp lệ theo ngày được chọn (kèm cơ chế tự bù toạ độ)
  const { points, unlocatedCount } = useMemo(() => {
    if (!days || days.length === 0) return { points: [], unlocatedCount: 0 };

    const pts: MappedPoint[] = [];
    let orderCounter = 1;
    let missing = 0;

    const filteredDays =
      selectedDay === "all" ? days : days.filter((d) => d.dayIndex === selectedDay);

    filteredDays.forEach((day) => {
      (day.items ?? []).forEach((item, idx) => {
        let lat =
          typeof item.latitude === "number"
            ? item.latitude
            : typeof item.latitude === "string"
            ? parseFloat(item.latitude)
            : null;
        let lng =
          typeof item.longitude === "number"
            ? item.longitude
            : typeof item.longitude === "string"
            ? parseFloat(item.longitude)
            : null;

        // Nếu thiếu toạ độ, tự động dò tìm trong danh sách địa điểm của thành phố từ Database
        if (
          (lat == null || lng == null || isNaN(lat) || isNaN(lng)) &&
          cityPlaces.length > 0 &&
          item.title
        ) {
          const normTitle = item.title.trim().toLowerCase();
          const match = cityPlaces.find((cp) => {
            const normName = cp.name.trim().toLowerCase();
            return (
              normName === normTitle ||
              normTitle.includes(normName) ||
              normName.includes(normTitle)
            );
          });
          if (
            match &&
            typeof match.latitude === "number" &&
            typeof match.longitude === "number" &&
            !isNaN(match.latitude) &&
            !isNaN(match.longitude)
          ) {
            lat = match.latitude;
            lng = match.longitude;
          }
        }

        if (
          typeof lat === "number" &&
          typeof lng === "number" &&
          !isNaN(lat) &&
          !isNaN(lng)
        ) {
          pts.push({
            id: item.id || `${day.dayIndex}-${idx}`,
            order: orderCounter++,
            dayIndex: day.dayIndex,
            title: item.title,
            placeId: item.placeId,
            description: item.description,
            time: item.time,
            type: item.type,
            costVnd: item.costVnd,
            lat,
            lng,
          });
        } else {
          missing++;
        }
      });
    });

    return { points: pts, unlocatedCount: missing };
  }, [days, selectedDay, cityPlaces]);

  // Khởi tạo Leaflet Map (SSR safe)
  useEffect(() => {
    let isCancelled = false;

    async function initMap() {
      if (typeof window === "undefined" || !mapContainerRef.current) return;
      if (mapInstanceRef.current) return; // Đã khởi tạo

      const L = await import("leaflet");

      if (isCancelled || !mapContainerRef.current) return;

      // Xác định tâm bản đồ mặc định
      let defaultCenter: [number, number] = [16.0544, 108.2022]; // Đà Nẵng
      if (city && CITY_COORDINATES[city]) {
        defaultCenter = CITY_COORDINATES[city];
      } else if (points.length > 0) {
        defaultCenter = [points[0].lat, points[0].lng];
      }

      const map = L.map(mapContainerRef.current, {
        center: defaultCenter,
        zoom: 13,
        zoomControl: false,
      });

      // Thêm nút zoom ở góc phải trên
      L.control.zoom({ position: "topright" }).addTo(map);

      // Khởi tạo Tile layer ban đầu
      const initialTile = createTileLayer(L, mapStyle);
      initialTile.addTo(map);
      tileLayerRef.current = initialTile;

      // Nhóm layer quản lý markers và route
      const routeLayer = L.layerGroup().addTo(map);
      const markersLayer = L.layerGroup().addTo(map);

      mapInstanceRef.current = map;
      routeLayerRef.current = routeLayer;
      markersLayerRef.current = markersLayer;
      setMapReady(true);

      // Resize map sau khi mount xong
      setTimeout(() => {
        if (!isCancelled && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 250);
    }

    initMap();

    return () => {
      isCancelled = true;
      setMapReady(false);
      if (mapInstanceRef.current) {
        if (tileLayerRef.current) {
          mapInstanceRef.current.removeLayer(tileLayerRef.current);
          tileLayerRef.current = null;
        }
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
        routeLayerRef.current = null;
        markersMapRef.current.clear();
      }
    };
  }, [city]);

  // Đổi kiểu bản đồ (Đường phố / Vệ tinh / Esri) mượt mà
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

  // Cập nhật Markers và Tuyến đường VietMap khi `points` hoặc `vehicle` thay đổi
  useEffect(() => {
    let isCancelled = false;

    async function updateMapElements() {
      if (!mapReady || !mapInstanceRef.current || !markersLayerRef.current || !routeLayerRef.current) {
        return;
      }

      const L = await import("leaflet");
      if (isCancelled) return;

      const map = mapInstanceRef.current;
      const markersLayer = markersLayerRef.current;
      const routeLayer = routeLayerRef.current;

      markersLayer.clearLayers();
      routeLayer.clearLayers();
      markersMapRef.current.clear();

      // Nếu không có điểm nào
      if (points.length === 0) {
        setRouteData(null);
        setRouteSource(null);
        if (city && CITY_COORDINATES[city]) {
          map.setView(CITY_COORDINATES[city], 13);
        }
        return;
      }

      // 1. Thêm Markers cho các điểm
      const latLngBounds: [number, number][] = [];

      points.forEach((p) => {
        latLngBounds.push([p.lat, p.lng]);

        const pinColor = CATEGORY_COLORS[p.type] || "#4f46e5";
        const typeInfo = TYPE_STYLE[p.type] || DEFAULT_TYPE_STYLE;

        // Custom DivIcon đẹp mắt với số thứ tự và hiệu ứng bóng
        const customIcon = L.divIcon({
          className: "custom-leaflet-marker",
          html: `
            <div style="position: relative; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
              <div style="
                width: 32px;
                height: 32px;
                border-radius: 9999px;
                background-color: ${pinColor};
                color: #ffffff;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 700;
                font-size: 13px;
                box-shadow: 0 4px 10px rgba(0, 0, 0, 0.25);
                border: 2.5px solid #ffffff;
                transition: transform 0.15s ease;
              " class="marker-pin-circle">
                ${p.order}
              </div>
              <div style="
                width: 0;
                height: 0;
                border-left: 6px solid transparent;
                border-right: 6px solid transparent;
                border-top: 7px solid ${pinColor};
                margin-top: -1px;
              "></div>
            </div>
          `,
          iconSize: [32, 40],
          iconAnchor: [16, 39],
          popupAnchor: [0, -40],
        });

        const marker = L.marker([p.lat, p.lng], { icon: customIcon });

        const discoverUrl = getPlaceDiscoverUrl(
          { placeId: p.placeId, title: p.title },
          cityPlaces,
          city
        );

        // Popup phong phú
        const popupContent = `
          <div style="font-family: inherit; min-width: 210px; max-width: 280px; padding: 2px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; gap: 8px;">
              <span style="font-size: 11px; font-weight: 700; color: #4338ca; background-color: #eef2ff; padding: 2px 8px; border-radius: 9999px; border: 1px solid #c7d2fe;">
                Điểm #${p.order} · ${p.time || "Hoạt động"}
              </span>
              <span style="font-size: 11px; font-weight: 600; color: ${pinColor};">
                ${typeInfo.label}
              </span>
            </div>
            <a
              href="${discoverUrl}"
              target="_blank"
              rel="noopener noreferrer"
              style="font-size: 14px; font-weight: 700; color: #0f172a; text-decoration: none; margin: 0 0 4px 0; line-height: 1.3; display: flex; align-items: center; justify-content: space-between; gap: 4px;"
              title="Xem trang khám phá của ${p.title}"
            >
              <span>${p.title}</span>
              <span style="font-size: 12px; color: #0284c7;">↗</span>
            </a>
            ${
              p.description
                ? `<p style="font-size: 12px; color: #475569; margin: 0 0 6px 0; line-height: 1.45;">${p.description}</p>`
                : ""
            }
            ${
              p.costVnd && p.costVnd > 0
                ? `<div style="font-size: 12px; font-weight: 700; color: #d97706; margin-top: 4px;">
                    Chi phí: ${formatVND(p.costVnd)}
                  </div>`
                : ""
            }
            <div style="margin-top: 6px; padding-top: 4px; border-top: 1px solid #f1f5f9; font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between; align-items: center;">
              <span>Toạ độ: ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}</span>
              <a
                href="${discoverUrl}"
                target="_blank"
                rel="noopener noreferrer"
                style="display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 600; color: #0284c7; text-decoration: none; padding: 2px 7px; border-radius: 6px; background: #f0f9ff; border: 1px solid #bae6fd;"
              >
                🧭 Khám phá ↗
              </a>
            </div>
          </div>
        `;

        marker.bindPopup(popupContent, { closeButton: false, offset: [0, -5] });

        marker.on("click", () => {
          setActivePointId(p.id);
        });

        markersLayer.addLayer(marker);
        markersMapRef.current.set(p.id, marker);
      });

      // Căn chỉnh khung nhìn hiển thị ngay các ghim vừa vẽ
      if (latLngBounds.length === 1) {
        map.setView(latLngBounds[0], 15);
      } else if (latLngBounds.length >= 2) {
        map.fitBounds(latLngBounds, { padding: [50, 50], maxZoom: 16 });
      }

      // Làm tươi kích thước bản đồ
      setTimeout(() => {
        if (!isCancelled && mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 100);

      // 2. Định tuyến Routing (nếu >= 2 điểm)
      if (points.length >= 2) {
        setIsRouting(true);
        try {
          const waypoints = points.map((p) => ({ lat: p.lat, lng: p.lng }));
          const res = await apiFetch<{ data: VietMapRouteData }>("/map/directions", {
            method: "POST",
            json: {
              waypoints,
              vehicle,
            },
          });

          if (isCancelled) return;

          const route = res.data;
          setRouteData(route);
          setRouteSource("vietmap");

          if (
            route.geometry &&
            route.geometry.coordinates &&
            route.geometry.coordinates.length > 0
          ) {
            // VietMap trả về [lng, lat] GeoJSON → đổi sang Leaflet [lat, lng]
            const polylinePoints: [number, number][] = route.geometry.coordinates.map(
              ([lng, lat]) => [lat, lng]
            );

            // Đường viền ngoài tạo hiệu ứng nổi bật (shadow glow)
            const shadowPoly = L.polyline(polylinePoints, {
              color: "#1e1b4b",
              weight: 8,
              opacity: 0.15,
              lineCap: "round",
              lineJoin: "round",
            });
            routeLayer.addLayer(shadowPoly);

            // Đường vẽ tuyến đường chính theo phương tiện
            const mainColor = vehicle === "car" ? "#4f46e5" : "#059669";
            const mainPoly = L.polyline(polylinePoints, {
              color: mainColor,
              weight: 5,
              opacity: 0.88,
              lineCap: "round",
              lineJoin: "round",
            });
            routeLayer.addLayer(mainPoly);

            // Căn chỉnh khung nhìn bao trọn tuyến đường
            map.fitBounds(mainPoly.getBounds(), {
              padding: [40, 40],
              maxZoom: 16,
            });
          } else {
            // Fallback vẽ đường nối thẳng nếu geometry rỗng
            drawFallbackPolyline(L, points, map, routeLayer);
          }
        } catch (err) {
          console.warn("VietMap Routing API unavailable, using straight-line fallback:", err);
          if (isCancelled) return;
          drawFallbackPolyline(L, points, map, routeLayer);
        } finally {
          if (!isCancelled) setIsRouting(false);
        }
      } else {
        // Chỉ có 1 điểm duy nhất
        setRouteData(null);
        setRouteSource(null);
        map.setView([points[0].lat, points[0].lng], 15);
      }
    }

    updateMapElements();

    return () => {
      isCancelled = true;
    };
  }, [mapReady, points, vehicle, city]);

  // Vẽ lộ trình thẳng dự phòng khi VietMap không phản hồi
  const drawFallbackPolyline = (
    L: any,
    pts: MappedPoint[],
    map: any,
    layerGroup: any
  ) => {
    const latLngs: [number, number][] = pts.map((p) => [p.lat, p.lng]);

    // Vẽ đường nét đứt dự phòng
    const fallbackPoly = L.polyline(latLngs, {
      color: "#6366f1",
      weight: 3.5,
      dashArray: "6, 8",
      opacity: 0.75,
      lineCap: "round",
    });
    layerGroup.addLayer(fallbackPoly);

    // Tính xấp xỉ cự ly bằng Haversine
    let totalKm = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      totalKm += haversineDistance(pts[i].lat, pts[i].lng, pts[i + 1].lat, pts[i + 1].lng);
    }

    const estimatedMins = Math.round((totalKm / (vehicle === "car" ? 35 : 30)) * 60);
    const rate = vehicle === "car" ? 8000 : 4000;
    const baseFare = 12000;

    setRouteData({
      distance: Math.round(totalKm * 1000),
      distanceKm: totalKm.toFixed(1),
      duration: estimatedMins * 60000,
      durationMinutes: estimatedMins,
      costEstimate: {
        vehicle,
        distanceKm: Number(totalKm.toFixed(1)),
        estimatedCost: Math.round(baseFare + totalKm * rate),
        currency: "VND",
        note: "Ước tính theo đường thẳng dự phòng.",
      },
    });
    setRouteSource("fallback");

    map.fitBounds(fallbackPoly.getBounds(), {
      padding: [40, 40],
      maxZoom: 16,
    });
  };

  // Click vào điểm dừng để bay đến và mở popup
  const handleFocusPoint = useCallback((p: MappedPoint) => {
    setActivePointId(p.id);
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([p.lat, p.lng], 16, { duration: 0.8 });
    const marker = markersMapRef.current.get(p.id);
    if (marker) {
      setTimeout(() => {
        marker.openPopup();
      }, 400);
    }
  }, []);

  // Căn chỉnh khung bao trọn tất cả điểm
  const handleFitAll = useCallback(() => {
    if (!mapInstanceRef.current || points.length === 0) return;
    const L = (window as any).L;
    if (points.length === 1) {
      mapInstanceRef.current.setView([points[0].lat, points[0].lng], 15);
      return;
    }
    const bounds = points.map((p) => [p.lat, p.lng] as [number, number]);
    mapInstanceRef.current.fitBounds(bounds, {
      padding: [50, 50],
      maxZoom: 16,
    });
  }, [points]);

  const usedTypes = useMemo(() => {
    const set = new Set<string>();
    points.forEach((p) => set.add(p.type));
    return Array.from(set);
  }, [points]);

  const legend = usedTypes.length
    ? usedTypes
    : ["ATTRACTION", "FOOD", "HOTEL", "ACTIVITY", "TRANSPORT"];

  return (
    <div className="card overflow-hidden border border-slate-200/80 shadow-card">
      {/* 1. Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <IconMap size={18} />
          </span>
          <div>
            <h3 className="text-[15px] font-bold text-slate-900 leading-tight">
              Bản đồ hành trình & VietMap Routing
            </h3>
            <p className="text-xs text-slate-500">
              Định tuyến đường đi thông minh theo đường bộ Việt Nam
            </p>
          </div>
        </div>

        {/* Bộ lọc ngày & Phương tiện */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Lọc theo ngày */}
          {dayIndices.length > 1 && (
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 text-xs font-medium">
              <button
                onClick={() => setSelectedDay("all")}
                className={`rounded-md px-2.5 py-1 transition-all ${
                  selectedDay === "all"
                    ? "bg-white font-semibold text-brand-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tất cả ({points.length})
              </button>
              {dayIndices.map((idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedDay(idx)}
                  className={`rounded-md px-2.5 py-1 transition-all ${
                    selectedDay === idx
                      ? "bg-white font-semibold text-brand-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Ngày {idx}
                </button>
              ))}
            </div>
          )}

          {/* Toggle Ô tô / Xe máy */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 text-xs font-medium">
            <button
              onClick={() => setVehicle("car")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition-all ${
                vehicle === "car"
                  ? "bg-white font-semibold text-brand-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Định tuyến cho ô tô / taxi"
            >
              <span>🚗</span> Ô tô
            </button>
            <button
              onClick={() => setVehicle("bike")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition-all ${
                vehicle === "bike"
                  ? "bg-white font-semibold text-brand-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Định tuyến cho xe máy"
            >
              <span>🛵</span> Xe máy
            </button>
          </div>

          {/* Chọn Kiểu Bản Đồ (Đường phố / Vệ tinh / Esri) */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 text-xs font-medium">
            <button
              onClick={() => setMapStyle("streets")}
              className={`rounded-md px-2.5 py-1 transition-all ${
                mapStyle === "streets"
                  ? "bg-white font-semibold text-brand-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Bản đồ đường phố Google Maps (tiếng Việt)"
            >
              🗺️ Đường phố
            </button>
            <button
              onClick={() => setMapStyle("hybrid")}
              className={`rounded-md px-2.5 py-1 transition-all ${
                mapStyle === "hybrid"
                  ? "bg-white font-semibold text-brand-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Bản đồ ảnh vệ tinh kết hợp nhãn đường Google"
            >
              🛰️ Vệ tinh
            </button>
            <button
              onClick={() => setMapStyle("esri")}
              className={`rounded-md px-2.5 py-1 transition-all ${
                mapStyle === "esri"
                  ? "bg-white font-semibold text-brand-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="Bản đồ GIS Esri World Street"
            >
              🌐 Esri
            </button>
          </div>

          {/* Nút căn chỉnh toàn bộ */}
          <button
            onClick={handleFitAll}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
            title="Căn bản đồ vừa tất cả các điểm"
          >
            🎯 Vừa khung
          </button>
        </div>
      </div>

      {/* 2. Route Statistics Banner */}
      {points.length >= 2 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-50/60 via-slate-50 to-emerald-50/50 px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 font-bold text-slate-800">
              <IconRoute size={15} className="text-brand-600" />
              Lộ trình di chuyển ({vehicle === "car" ? "Ô tô" : "Xe máy"}):
            </span>

            {isRouting ? (
              <span className="flex items-center gap-1.5 text-brand-700 font-medium">
                <span className="h-2 w-2 animate-ping rounded-full bg-brand-500" />
                Đang tính toán tuyến đường qua VietMap...
              </span>
            ) : routeData ? (
              <>
                <span className="rounded-md bg-white px-2.5 py-1 font-semibold text-slate-800 shadow-2xs border border-slate-200/70">
                  📍 {routeData.distanceKm} km
                </span>
                <span className="rounded-md bg-white px-2.5 py-1 font-semibold text-slate-800 shadow-2xs border border-slate-200/70">
                  ⏱ ~{routeData.durationMinutes} phút
                </span>
                {routeData.costEstimate && (
                  <span className="rounded-md bg-amber-50 px-2.5 py-1 font-bold text-amber-800 shadow-2xs border border-amber-200">
                    💰 Ước tính: {formatVND(routeData.costEstimate.estimatedCost)}
                  </span>
                )}
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {routeSource === "vietmap" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                VietMap Routing API
              </span>
            ) : routeSource === "fallback" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                Đường nối dự phòng
              </span>
            ) : null}
          </div>
        </div>
      )}

      {/* Thông báo nếu có địa điểm chưa có toạ độ */}
      {unlocatedCount > 0 && (
        <div className="flex items-center justify-between bg-amber-50/70 px-5 py-2 text-xs text-amber-800 border-b border-amber-100">
          <span>
            ⚠️ Có <strong>{unlocatedCount}</strong> địa điểm chưa có toạ độ GPS nên không thể hiển thị trên bản đồ.
          </span>
          <span className="text-[11px] text-amber-700">
            Hệ thống hiển thị {points.length} điểm đã xác định toạ độ.
          </span>
        </div>
      )}

      {/* 3. Khung Bản đồ Leaflet */}
      <div className="relative h-[460px] w-full overflow-hidden bg-slate-100 sm:h-[540px]">
        {/* Leaflet container */}
        <div ref={mapContainerRef} className="h-full w-full z-0" />

        {/* Thông báo trực quan khi chưa có toạ độ nào */}
        {points.length === 0 && (
          <div className="absolute inset-0 z-[500] flex items-center justify-center bg-slate-900/25 backdrop-blur-[2px]">
            <div className="max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl border border-slate-200 mx-4">
              <span className="flex h-11 w-11 mx-auto items-center justify-center rounded-full bg-amber-50 text-amber-600 mb-2.5">
                <IconPin size={22} />
              </span>
              <h4 className="text-sm font-bold text-slate-900">
                Chưa có toạ độ điểm dừng nào
              </h4>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Các hoạt động trong lịch trình hiện tại chưa có toạ độ GPS.
                Hãy chuyển sang tab &quot;Lịch trình&quot; để chọn địa điểm từ cơ sở dữ liệu hoặc tạo lịch trình mới.
              </p>
            </div>
          </div>
        )}

        {/* Overlay loading khi đang định tuyến */}
        {isRouting && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[500] flex items-center gap-2 rounded-full bg-slate-900/85 px-4 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur">
            <span className="h-2 w-2 animate-ping rounded-full bg-brand-400" />
            Đang tải dữ liệu đường phố VietMap…
          </div>
        )}

        {/* Chú thích loại địa điểm (Legend) */}
        <div className="absolute bottom-3 left-3 z-[500] flex flex-wrap gap-x-3 gap-y-1 rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2 shadow-md backdrop-blur">
          {legend.map((type) => {
            const style = TYPE_STYLE[type] ?? DEFAULT_TYPE_STYLE;
            const dotColor = CATEGORY_COLORS[type] || "#4f46e5";
            return (
              <span
                key={type}
                className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shadow-2xs"
                  style={{ backgroundColor: dotColor }}
                />
                {style.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* 4. Danh sách các điểm dừng theo thứ tự bên dưới bản đồ */}
      {points.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/50 p-4">
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Thứ tự các điểm dừng ({points.length} điểm) — Bấm vào để xem vị trí
            </h4>
            <span className="text-xs text-slate-400">
              Tự động khớp số thứ tự với ghim trên bản đồ
            </span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-2 pt-1 scrollbar-thin">
            {points.map((p) => {
              const pinColor = CATEGORY_COLORS[p.type] || "#4f46e5";
              const isSelected = activePointId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => handleFocusPoint(p)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all max-w-[240px] ${
                    isSelected
                      ? "border-brand-500 bg-brand-50/80 shadow-xs ring-1 ring-brand-400"
                      : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-2xs"
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-2xs"
                    style={{ backgroundColor: pinColor }}
                  >
                    {p.order}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 leading-tight">
                      {p.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                      {p.time && <span>{p.time}</span>}
                      {p.time && <span>·</span>}
                      <span className="font-medium truncate" style={{ color: pinColor }}>
                        {TYPE_STYLE[p.type]?.label || p.type}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
