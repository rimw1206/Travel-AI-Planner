/**
 * Đối chiếu tọa độ Place trong DB với kết quả tìm kiếm VietMap theo tên + thành phố.
 * Không ghi DB. Chỉ xuất report để con người duyệt trước khi sửa dữ liệu.
 *
 * npm run audit:coordinates
 * npm run audit:coordinates -- --city "Đà Lạt" --threshold 750
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { prisma } from "../db/prismaClient";
import { SEED_PLACES } from "./seed/placesData";

const endpoint = "https://maps.vietmap.vn/api/search/v4";
const detailEndpoint = "https://maps.vietmap.vn/api/place/v4";
const key = process.env.VIETMAP_API_KEY;
const argv = process.argv.slice(2);
const option = (name: string) => {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
};
const city = option("--city");
const thresholdMeters = Number(option("--threshold") || 750);
const limit = Number(option("--limit") || 0);
const offset = Math.max(0, Number(option("--offset") || 0));
const fromSeedFiles = argv.includes("--seed-files");
// VietMap áp dụng rate limit khá thấp; một luồng là mặc định để báo cáo không bị nhiễu 429.
const concurrency = Math.max(1, Number(option("--concurrency") || 1));
const outputPath = option("--output");
const resume = argv.includes("--resume");
const maxRateLimitWaits = Math.max(1, Number(option("--max-rate-limit-waits") || 3));

type MapResult = { ref_id?: string; name?: string; display?: string; address?: string; lat?: number | string; lng?: number | string; longitude?: number | string; latitude?: number | string; location?: { lat?: number; lng?: number; latitude?: number; longitude?: number }; boundaries?: Array<{ name?: string; full_name?: string }> };

class RateLimitError extends Error {
  constructor(public readonly waitMs: number) {
    super("VietMap đang giới hạn lượt truy vấn (HTTP 429).");
  }
}

class RateLimitDeferredError extends Error {
  constructor() {
    super("VietMap vẫn giới hạn lượt truy vấn sau các lần chờ.");
  }
}

function norm(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
}

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

async function search(text: string): Promise<MapResult[]> {
  const url = new URL(endpoint);
  url.searchParams.set("apikey", key!);
  url.searchParams.set("text", text);
  url.searchParams.set("size", "5");
  const response = await fetchWithRetry(url);
  if (!response.ok) throw new Error(`VietMap HTTP ${response.status}`);
  const body: any = await response.json();
  return Array.isArray(body) ? body : body.data || body.results || [];
}

async function detail(refId: string): Promise<MapResult | null> {
  const url = new URL(detailEndpoint);
  url.searchParams.set("apikey", key!);
  url.searchParams.set("refid", refId);
  const response = await fetchWithRetry(url);
  if (!response.ok) return null;
  const body: any = await response.json();
  return body.data || body.result || body;
}

async function fetchWithRetry(url: URL) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (response.status !== 429) return response;
  const retryAfter = Number(response.headers.get("retry-after"));
  throw new RateLimitError(Number.isFinite(retryAfter) ? retryAfter * 1_000 : 60_000);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRateLimitRetry<T>(work: () => Promise<T>) {
  for (let attempt = 0; attempt < maxRateLimitWaits; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof RateLimitError)) throw error;
      if (attempt === maxRateLimitWaits - 1) throw new RateLimitDeferredError();
      const waitMs = Math.max(error.waitMs, 60_000);
      console.error(`VietMap giới hạn lượt gọi. Tạm dừng ${Math.round(waitMs / 1_000)} giây rồi tiếp tục...`);
      await sleep(waitMs);
    }
  }
  throw new Error("Không thể hoàn tất truy vấn VietMap.");
}

function coordinates(result?: MapResult | null) {
  if (!result) return null;
  const lat = Number(result.lat ?? result.latitude ?? result.location?.lat ?? result.location?.latitude);
  const lng = Number(result.lng ?? result.longitude ?? result.location?.lng ?? result.location?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function belongsToCity(result: MapResult, placeCity: string) {
  const haystack = [result.address, result.display, ...(result.boundaries || []).flatMap((item) => [item.name, item.full_name])].filter(Boolean).join(" ");
  return norm(haystack).includes(norm(placeCity));
}

function searchableTerms(text: string, city: string) {
  const cityTerms = new Set(norm(city).split(/[^a-z0-9]+/).filter(Boolean));
  return norm(text).split(/[^a-z0-9]+/).filter((term) => term.length > 1 && !cityTerms.has(term));
}

function nameScore(placeName: string, city: string, result: MapResult) {
  const expectedTerms = new Set(searchableTerms(placeName, city));
  const actualTerms = new Set(searchableTerms(result.name || result.display || "", city));
  const expected = [...expectedTerms].join(" ");
  const actual = [...actualTerms].join(" ");
  if (!expected || !actual) return 0;
  if ([...expectedTerms].every((term) => actualTerms.has(term))) return 1;
  let shared = 0;
  for (const term of expectedTerms) if (actualTerms.has(term)) shared++;
  return shared / expectedTerms.size;
}

function addressScore(address: string | null | undefined, city: string, result: MapResult) {
  if (!address) return 0;
  const expected = new Set(searchableTerms(address, city));
  const actual = new Set(searchableTerms(result.address || result.display || "", city));
  if (!expected.size || !actual.size) return 0;
  let shared = 0;
  for (const term of expected) if (actual.has(term)) shared++;
  return shared / expected.size;
}

async function findMapMatch(place: { name: string; city: string; address?: string | null }) {
  const primary = await search(`${place.name}, ${place.city}`);
  const score = (result: MapResult) => {
    const name = nameScore(place.name, place.city, result);
    const address = addressScore(place.address, place.city, result);
    return { result, name, address, score: place.address ? name * 0.65 + address * 0.35 : name };
  };
  let best = primary.filter((result) => belongsToCity(result, place.city)).map(score).sort((a, b) => b.score - a.score)[0];

  // Tên thương hiệu thường có nhiều chi nhánh: luôn ưu tiên địa chỉ khi có.
  if (place.address) {
    const byAddress = await search(`${place.name}, ${place.address}`);
    const alternative = byAddress.filter((result) => belongsToCity(result, place.city)).map(score).sort((a, b) => b.score - a.score)[0];
    if (alternative && (!best || alternative.score > best.score)) best = alternative;
  }
  return best && best.name >= 0.6 && (!place.address || best.address >= 0.2) ? best.result : null;
}

async function main() {
  if (!key) throw new Error("Thiếu VIETMAP_API_KEY trong backend/.env.");
  const places = fromSeedFiles
    ? loadSeedFiles()
    : await prisma.place.findMany({
        where: { ...(city ? { city } : {}), latitude: { not: null }, longitude: { not: null } },
        select: { id: true, name: true, city: true, address: true, latitude: true, longitude: true },
        orderBy: [{ city: "asc" }, { name: "asc" }],
        take: limit || undefined,
      });
  const selected = (city ? places.filter((place) => place.city === city) : places).slice(offset, limit ? offset + limit : undefined);
  const targetPath = outputPath ? path.resolve(outputPath) : null;
  const priorRows = resume && targetPath && fs.existsSync(targetPath)
    ? JSON.parse(fs.readFileSync(targetPath, "utf8")).rows || []
    : [];
  const doneIds = new Set(priorRows.filter((row: any) => row.status !== "DEFERRED_RATE_LIMIT").map((row: any) => row.place?.id));
  const remaining = selected.filter((place) => !doneIds.has(place.id));
  const report: any[] = [...priorRows];
  let completed = 0;
  let haltedByRateLimit = false;
  const writeCheckpoint = () => {
    if (!targetPath) return;
    const summary = report.reduce((acc, row) => ({ ...acc, [row.status]: (acc[row.status] || 0) + 1 }), {} as Record<string, number>);
    fs.writeFileSync(targetPath, JSON.stringify({ source: fromSeedFiles ? "seed-files" : "database", thresholdMeters, offset, total: selected.length, checked: report.length, pending: remaining.length - completed, summary, rows: report, findings: report.filter((row) => row.status !== "OK") }, null, 2));
  };
  async function audit(place: (typeof selected)[number]) {
    try {
      const match = await withRateLimitRetry(() => findMapMatch(place));
      const refId = match?.ref_id;
      const resolved = refId ? (await withRateLimitRetry(() => detail(refId)) || match) : match;
      const coords = coordinates(resolved);
      if (!match) {
        report.push({ status: "NOT_FOUND", place, mapResult: null });
      } else if (resolved && resolved !== match && (!belongsToCity(resolved, place.city) || nameScore(place.name, place.city, resolved) < 0.6)) {
        // VietMap đôi lúc trả detail của một chi nhánh khác dù kết quả search đúng thành phố.
        // Không coi đây là lỗi của seed: cần một nguồn/đối chiếu thủ công khác.
        report.push({ status: "MAP_DETAIL_MISMATCH", place, searchResult: match, mapResult: resolved });
      } else if (!coords) {
        report.push({ status: "NO_COORDINATE", place, mapResult: resolved });
      } else {
        const distance = distanceMeters(place.latitude!, place.longitude!, coords.lat, coords.lng);
        report.push({
          status: distance > thresholdMeters ? "SUSPICIOUS" : "OK",
          distanceMeters: Math.round(distance),
          place,
          mapResult: { name: resolved?.name || match.name || match.display, address: resolved?.address || match.address, latitude: coords.lat, longitude: coords.lng },
        });
      }
    } catch (error) {
      const status = error instanceof RateLimitDeferredError ? "DEFERRED_RATE_LIMIT" : "ERROR";
      report.push({ status, place, error: error instanceof Error ? error.message : String(error) });
      if (status === "DEFERRED_RATE_LIMIT") haltedByRateLimit = true;
    } finally {
      completed++;
      if (completed % 10 === 0 || completed === remaining.length) writeCheckpoint();
      if (completed % 25 === 0 || completed === remaining.length) console.error(`Đã xác minh ${completed}/${remaining.length} địa điểm còn lại`);
    }
  }
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, remaining.length) }, async () => {
    while (!haltedByRateLimit && next < remaining.length) {
      const place = remaining[next++];
      await audit(place);
      await sleep(650);
    }
  }));
  writeCheckpoint();
  const summary = report.reduce((acc, row) => ({ ...acc, [row.status]: (acc[row.status] || 0) + 1 }), {} as Record<string, number>);
  const result = { source: fromSeedFiles ? "seed-files" : "database", thresholdMeters, offset, checked: report.length, total: selected.length, summary, findings: report.filter((row) => row.status !== "OK") };
  console.log(JSON.stringify(targetPath ? { ...result, findings: undefined, outputPath: targetPath } : result, null, 2));
  if (haltedByRateLimit) console.error("Đã lưu checkpoint vì VietMap vẫn giới hạn lượt gọi. Chạy lại với --resume để tiếp tục từ điểm chưa xác minh.");
}

function loadSeedFiles() {
  const curated = SEED_PLACES.map((place) => ({
    id: `curated:${place.name}`, name: place.name, city: place.city, address: place.address,
    latitude: place.latitude, longitude: place.longitude,
  }));
  const dir = path.resolve(process.cwd(), "..", "database");
  const csv = fs.readdirSync(dir)
    .filter((file) => /^(places_seed|places_manual).*\.csv$/i.test(file) && !file.endsWith(".bak"))
    .flatMap((file) => parse(fs.readFileSync(path.join(dir, file), "utf8"), { columns: true, skip_empty_lines: true })
      .map((row: any) => ({ id: `csv:${file}:${row.name}`, name: row.name, city: row.city, address: row.address, latitude: Number(row.latitude), longitude: Number(row.longitude) })));
  return [...curated, ...csv].filter((place) => Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
