import csv
import os
import sys
import time
import math
import re
import shutil
import unicodedata
import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("VIETMAP_API_KEY")
SEARCH_URL = "https://maps.vietmap.vn/api/search/v4"
PLACE_URL = "https://maps.vietmap.vn/api/place/v4"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", ".."))

# =========================
# CẤU HÌNH THEO THÀNH PHỐ
# =========================
# landmarks: (từ khóa, category). Mỗi landmark chỉ lấy 1 kết quả khớp tên.
CITIES = {
    "da_lat": {
        "name": "Đà Lạt",
        "bounds": {"min_lat": 11.85, "max_lat": 12.05, "min_lng": 108.35, "max_lng": 108.60},
        "center": (11.94, 108.44),
        "radius_m": 8000,
        "sight_radius_m": 13000,
        "price_multiplier": 1.0,
        "landmarks": [
            ("nhà thờ chính tòa", "historical"), ("chùa Linh Phước", "historical"),
            ("dinh Bảo Đại", "historical"), ("ga Đà Lạt", "historical"),
            ("núi Langbiang", "attraction"), ("thung lũng tình yêu", "attraction"),
            ("hồ Tuyền Lâm", "attraction"), ("thác Datanla", "attraction"),
            ("hồ Xuân Hương", "attraction"), ("quảng trường Lâm Viên", "attraction"),
            ("đồi Mộng Mơ", "attraction"), ("crazy house", "attraction"),
            ("thiền viện Trúc Lâm", "attraction"),
            # Cafe nổi tiếng (nên tự kiểm tra tên trên bản đồ)
            ("Mê Linh Coffee Garden", "cafe"), ("Túi Mơ To", "cafe"),
            ("An Cafe", "cafe"), ("Horizon Coffee", "cafe"), ("Là Việt Coffee", "cafe"),
        ],
    },
    "da_nang": {
        "name": "Đà Nẵng",
        # Ước lượng, nên kiểm tra lại trên bản đồ
        "bounds": {"min_lat": 15.90, "max_lat": 16.20, "min_lng": 107.90, "max_lng": 108.35},
        "center": (16.06, 108.22),
        "radius_m": 15000,
        "sight_radius_m": 30000,
        "price_multiplier": 1.2,
        "landmarks": [
            ("Bà Nà Hills", "attraction"), ("cầu Rồng", "attraction"),
            ("Ngũ Hành Sơn", "attraction"), ("bán đảo Sơn Trà", "attraction"),
            ("bãi biển Mỹ Khê", "attraction"), ("bảo tàng Chăm", "cultural"),
            ("chợ Hàn", "cultural"), ("chợ Cồn", "cultural"),
        ],
    },
}

# (từ khóa chung, category). Tên thành phố được thêm vào phía sau.
GENERIC_QUERIES = [
    ("nhà hàng", "restaurant"), ("quán ăn ngon", "restaurant"),
    ("lẩu nướng", "restaurant"), ("bbq", "restaurant"), ("buffet", "restaurant"),
    ("quán bún phở", "restaurant"), ("quán cơm", "restaurant"), ("quán chay", "restaurant"),
    ("quán cafe", "cafe"), ("coffee", "cafe"), ("trà sữa", "cafe"),
    ("tiệm bánh mì", "bakery"), ("tiệm bánh ngọt", "bakery"),
    ("kem", "dessert"), ("chè", "dessert"), ("sữa chua", "dessert"),
    ("ăn vặt", "fast_food"), ("bánh tráng nướng", "fast_food"),
    ("quán nhậu", "bar"), ("bar", "bar"), ("pub", "bar"),
    ("khách sạn", "hotel"), ("hotel", "hotel"), ("homestay", "homestay"),
    ("resort", "resort"), ("villa nghỉ dưỡng", "resort"), ("nhà nghỉ", "homestay"),
    ("thác", "attraction"), ("hồ", "attraction"), ("vườn hoa", "attraction"),
    ("khu du lịch", "attraction"), ("công viên", "attraction"),
    ("bảo tàng", "cultural"), ("chợ đêm", "cultural"), ("chợ", "cultural"),
    ("nhà thờ", "historical"), ("chùa", "historical"),
    ("nem nướng", "restaurant"), ("bánh căn", "restaurant"),
    ("bánh ướt lòng gà", "restaurant"), ("gà nướng", "restaurant"),
    ("bún bò", "restaurant"), ("lẩu gà lá é", "restaurant"),
    ("cà phê view đồi", "cafe"), ("cà phê vườn", "cafe"),
    ("cà phê sân thượng", "cafe"),
    ("bánh mì xíu mại", "fast_food"), ("sữa đậu nành nóng", "fast_food"),
    ("khách sạn 4 sao", "hotel"), ("khách sạn 5 sao", "hotel"),
    ("boutique hotel", "hotel"), ("biệt thự cổ", "resort"),
]

LANDMARK_TOP_N = 5
DUPLICATE_DISTANCE_METERS = 100
SIGHT_CATEGORIES = ("attraction", "historical", "cultural")
START_ONLY = ("historical", "cultural")

# =========================
# FILTER
# =========================
def nfc(s):
    return unicodedata.normalize("NFC", s or "").lower()

BLACKLIST_RE = re.compile(
    r"(sơn nước|điện nước|thợ điện|nhà máy nước|thiết bị|vật liệu|xây dựng|nội thất|"
    r"cho thuê|thuê xe|giặt|sửa chữa|yoga|gym|nha khoa|bệnh viện|phòng khám|"
    r"sen đá|cây cảnh|bất động sản|karaoke|thú cưng|sofa|nệm|"
    r"thiết kế|thi công|nguyên liệu|đại lý|phân phối|"
    r"hồ bơi|tattoo|ubnd|hợp tác xã|bãi xe|cắm trại|camping|"
    r"mobifone|viettel|vinaphone|moneygram|ngân hàng|\batm\b|nr gđ|"
    r"bida|billiard|golf|\bpet\b)"
)

NOT_FOR_SIGHTS = re.compile(
    r"(cafe|coffee|cà phê|nhà hàng|quán|ẩm thực|homestay|khách sạn|hotel|villa|resort|công ty|tour)"
)

CATEGORY_NAME_HINTS = {
    "hotel": ["khách sạn", "hotel", "otel"],
    "homestay": ["homestay", "nhà nghỉ", "hostel", "motel"],
    "resort": ["resort", "villa", "khu nghỉ", "nghỉ dưỡng"],
    "historical": ["nhà thờ", "chùa", "đình", "đền", "dinh", "lăng", "ga", "biệt thự"],
    "cultural": ["bảo tàng", "chợ", "museum"],
    "attraction": ["thác", "hồ", "vườn", "khu du lịch", "du lịch", "đồi", "núi", "langbiang",
                   "tham quan", "cảnh", "thiền viện", "công viên", "suối", "thung lũng",
                   "quảng trường", "đường hầm", "cáp treo", "trang trại", "đèo", "làng",
                   "crazy house", "bãi biển", "biển", "cầu"],
}

GENERIC_TOKENS = {
    "nhà", "hàng", "quán", "ăn", "ngon", "cơm", "nhậu", "chay", "cafe", "coffee", "cà", "phê",
    "bar", "pub", "khách", "sạn", "hotel", "homestay", "resort", "villa", "nghỉ", "bánh", "mì",
    "tiệm", "buffet", "lẩu", "nướng", "bbq", "luxury", "thức", "gần", "24h", "yes",
    "giá", "rẻ", "đẹp", "view", "kem", "chè", "trà", "sữa", "vặt",
    "du", "lịch", "khu", "điểm", "tham", "quan", "dưỡng", "biệt", "thự",
}

def has_word(n, kw):
    return re.search(rf"(?<!\w){re.escape(nfc(kw))}(?!\w)", n) is not None

def starts_with_word(n, kw):
    return re.match(rf"{re.escape(nfc(kw))}(?!\w)", n) is not None

def is_generic_name(name, city_tokens):
    toks = re.findall(r"\w+", nfc(name))
    allowed = GENERIC_TOKENS | city_tokens
    return bool(toks) and all(t in allowed for t in toks)

def passes_category_filter(name, category):
    n = nfc(name)
    hints = CATEGORY_NAME_HINTS.get(category)
    if hints is None:
        return True
    if category in SIGHT_CATEGORIES and NOT_FOR_SIGHTS.search(n):
        return False
    if category in START_ONLY:   # "Chợ ...", "Nhà thờ ..." phải đứng đầu tên
        return any(starts_with_word(n, h) for h in hints)
    return any(has_word(n, h) for h in hints)

def landmark_ok(name, landmark, category):
    n = nfc(name)
    if not all(has_word(n, w) for w in re.findall(r"\w+", nfc(landmark))):
        return False
    return not (category in SIGHT_CATEGORIES and NOT_FOR_SIGHTS.search(n))

def is_junk(name, category, city_tokens, strict=True):
    if not name:
        return False
    n = nfc(name)
    if BLACKLIST_RE.search(n):
        return True
    if not strict:
        return False                      # landmark: chỉ lọc blacklist
    if re.match(r"du lịch(?!\w)", n):     # "Du Lịch Đà Lạt" = công ty tour
        return True
    if is_generic_name(name, city_tokens):
        return True
    return not passes_category_filter(name, category)

# =========================
# HELPER
# =========================
def normalize_text(text):
    return " ".join((text or "").lower().strip().split())

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat, dlng = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlng / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

def is_inside(lat, lng, b):
    return b["min_lat"] <= lat <= b["max_lat"] and b["min_lng"] <= lng <= b["max_lng"]

def is_duplicate(place, existing):
    n = normalize_text(place["name"])
    sight = place["category"] in SIGHT_CATEGORIES
    for e in existing:
        en = normalize_text(e["name"])
        d = haversine(place["latitude"], place["longitude"], e["latitude"], e["longitude"])
        if sight and e["category"] in SIGHT_CATEGORIES:
            if n == en:
                return True
            if d <= 500 and (n in en or en in n):
                return True
        elif d <= DUPLICATE_DISTANCE_METERS and (n == en or n in en or en in n):
            return True
    return False

def get_json(url, params, tries=3):
    for i in range(tries):
        r = requests.get(url, params=params, timeout=30)
        if r.status_code == 429:
            wait = 2 * (i + 1)
            print(f"  [429] retry in {wait}s")
            time.sleep(wait)
            continue
        r.raise_for_status()
        return r.json()
    return None

def search_places(query):
    params = {"apikey": API_KEY, "text": query, "display_type": 5, "size": 15, "limit": 15}
    try:
        data = get_json(SEARCH_URL, params)
        if isinstance(data, list):
            return data
        if isinstance(data, dict):
            for key in ("data", "results", "items"):
                if isinstance(data.get(key), list):
                    return data[key]
    except Exception as e:
        print(f"  [Error] search '{query}': {e}")
    return []

def get_place_detail(ref_id):
    try:
        data = get_json(PLACE_URL, {"apikey": API_KEY, "refid": ref_id})
        if isinstance(data, dict):
            return data["data"] if isinstance(data.get("data"), dict) else data
    except Exception as e:
        print(f"  [Error] detail {ref_id}: {e}")
    return {}

PRICES = {
    "restaurant": (2, 120000), "cafe": (2, 70000), "bakery": (1, 50000),
    "dessert": (1, 45000), "fast_food": (1, 40000), "bar": (3, 200000),
    "hotel": (3, 800000), "homestay": (1, 350000), "resort": (3, 1500000),
    "attraction": (1, 50000), "historical": (1, 0), "cultural": (1, 0),
}

def get_price_info(category, multiplier):
    level, price = PRICES.get(category, (2, 100000))
    return level, int(round(price * multiplier / 1000.0) * 1000)

def build_searches(cfg):
    name = cfg["name"]
    s = [(f"{q} {name}", c, None) for q, c in GENERIC_QUERIES]
    s += [(f"{q} {name}", c, q) for q, c in cfg["landmarks"]]
    return s

# =========================
# MAIN
# =========================
def main():
    if len(sys.argv) < 2 or sys.argv[1] not in CITIES:
        print("Usage: python fetch_vietmap_places.py <city_key>")
        print("Cities:", ", ".join(CITIES))
        sys.exit(1)
    if not API_KEY:
        raise RuntimeError("Không tìm thấy VIETMAP_API_KEY")

    key = sys.argv[1]
    cfg = CITIES[key]
    city_name = cfg["name"]
    city_tokens = set(re.findall(r"\w+", nfc(city_name)))

    out_dir = os.path.join(PROJECT_ROOT, "database")
    os.makedirs(out_dir, exist_ok=True)
    output_file = os.path.join(out_dir, f"places_seed_{key}.csv")
    tmp_file = output_file + ".tmp"
    lock_file = output_file + ".lock"

    # Chặn chạy 2 tiến trình cùng lúc (nguyên nhân gây dòng hỏng / NUL byte)
    if os.path.exists(lock_file):
        print(f"Đang có tiến trình khác chạy ({lock_file}). Tắt nó hoặc xóa file lock nếu nó bị treo.")
        sys.exit(1)
    open(lock_file, "w").close()

    if os.path.exists(output_file):
        shutil.copy(output_file, f"{output_file}.{int(time.time())}.bak")

    fieldnames = ["name", "category", "city", "address", "latitude", "longitude",
                  "priceLevel", "avgPriceVnd", "description"]
    all_places, seen_refs = [], set()

    try:
        with open(tmp_file, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()

            for query, category, landmark in build_searches(cfg):
                strict = landmark is None
                print(f"\nSearching: {query} → [{category}]")
                results = search_places(query)
                time.sleep(0.65)
                if landmark:
                    results = results[:LANDMARK_TOP_N]
                done = False

                for result in results:
                    if done:
                        break
                    ref_id = result.get("ref_id") or result.get("refid") or result.get("id")
                    if not ref_id or ref_id in seen_refs:
                        continue

                    pre_name = result.get("name", "")
                    if pre_name:
                        if is_junk(pre_name, category, city_tokens, strict):
                            print(f"  SKIP [junk before]: {pre_name}")
                            continue
                        if landmark and not landmark_ok(pre_name, landmark, category):
                            continue
                    seen_refs.add(ref_id)

                    try:
                        time.sleep(0.65)
                        detail = get_place_detail(ref_id)
                        name = detail.get("name") or pre_name
                        if not name:
                            continue
                        if is_junk(name, category, city_tokens, strict):
                            print(f"  SKIP [junk after]: {name}")
                            continue
                        if landmark and not landmark_ok(name, landmark, category):
                            print(f"  SKIP [not landmark]: {name}")
                            continue

                        lat = detail.get("lat") or result.get("lat")
                        lng = detail.get("lng") or result.get("lng")
                        if lat is None or lng is None:
                            continue
                        lat, lng = float(lat), float(lng)

                        if not is_inside(lat, lng, cfg["bounds"]):
                            print(f"  SKIP [outside]: {name}")
                            continue
                        radius = cfg["sight_radius_m"] if category in SIGHT_CATEGORIES else cfg["radius_m"]
                        if haversine(lat, lng, *cfg["center"]) > radius:
                            print(f"  SKIP [far]: {name}")
                            continue

                        address = detail.get("address") or result.get("address", "")
                        level, price = get_price_info(category, cfg["price_multiplier"])
                        place = {
                            "name": name, "category": category, "city": city_name,
                            "address": address, "latitude": lat, "longitude": lng,
                            "priceLevel": level, "avgPriceVnd": price,
                            "description": f"{name} - {category.replace('_', ' ')} tại {city_name}.",
                        }
                        if is_duplicate(place, all_places):
                            print(f"  SKIP [duplicate]: {name}")
                            continue

                        all_places.append(place)
                        writer.writerow(place)
                        f.flush()
                        print(f"  ADD: {name}")
                        if landmark:
                            done = True
                    except Exception as e:
                        print(f"  ERROR {pre_name}: {e}")

        os.replace(tmp_file, output_file)
        print(f"\nDONE. {city_name}: {len(all_places)} places → {output_file}")
    finally:
        if os.path.exists(lock_file):
            os.remove(lock_file)

if __name__ == "__main__":
    main()