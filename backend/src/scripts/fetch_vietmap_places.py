"""
fetch_vietmap_places.py — Vietmap Search API → CSV seed

Chiến lược tọa độ 2 tầng:
  - LANDMARKS: tọa độ Google Maps được hardcode → chính xác 100%, không phụ thuộc API
  - GENERIC QUERIES: lấy top 10 kết quả, chọn cái khớp tên + nằm trong bbox (không blind top-1)

Usage:
    python fetch_vietmap_places.py da_nang            # 1 thành phố
    python fetch_vietmap_places.py da_nang hue        # nhiều thành phố
    python fetch_vietmap_places.py --all              # tất cả thành phố
    python fetch_vietmap_places.py da_nang --resume   # tiếp tục nếu bị ngắt
    python fetch_vietmap_places.py --list             # liệt kê thành phố hỗ trợ

Output: database/places_seed_<city_key>.csv
"""

import csv, os, sys, time, math, re, shutil, json, unicodedata
import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY    = os.getenv("VIETMAP_API_KEY")
SEARCH_URL = "https://maps.vietmap.vn/api/search/v4"
PLACE_URL  = "https://maps.vietmap.vn/api/place/v4"

SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "..", ".."))

# ============================================================
# CẤU HÌNH THÀNH PHỐ
# Mỗi landmark: (tên tìm kiếm, category, lat, lng)
# lat/lng lấy từ Google Maps — chính xác, không phụ thuộc Vietmap API
# ============================================================
CITIES = {
    "da_lat": {
        "name": "Đà Lạt",
        "bounds": {"min_lat": 11.85, "max_lat": 12.05, "min_lng": 108.35, "max_lng": 108.60},
        "center": (11.94, 108.44),
        "radius_m": 8000,
        "sight_radius_m": 13000,
        "price_multiplier": 1.0,
        # (tên fetch, category, lat_google, lng_google)
        "landmarks": [
            ("Hồ Xuân Hương Đà Lạt",        "attraction", 11.9388,  108.4378),
            ("Thác Datanla Đà Lạt",          "attraction", 11.9104,  108.4473),
            ("Thung Lũng Tình Yêu Đà Lạt",   "attraction", 11.9722,  108.4315),
            ("Hồ Tuyền Lâm Đà Lạt",          "attraction", 11.8876,  108.4367),
            ("Đồi Mộng Mơ Đà Lạt",           "attraction", 11.9202,  108.4361),
            ("Vườn Hoa Đà Lạt",              "attraction", 11.9449,  108.4404),
            ("Crazy House Đà Lạt",            "attraction", 11.9327,  108.4363),
            ("Thiền Viện Trúc Lâm Đà Lạt",   "attraction", 11.8964,  108.4311),
            ("Quảng Trường Lâm Viên Đà Lạt",  "attraction", 11.9409,  108.4423),
            ("Núi Langbiang",                 "attraction", 12.0481,  108.4422),
            ("Ga Đà Lạt",                    "historical", 11.9432,  108.4484),
            ("Dinh Bảo Đại Đà Lạt",          "historical", 11.9261,  108.4509),
            ("Chùa Linh Phước Đà Lạt",       "historical", 11.9181,  108.4769),
            ("Nhà Thờ Chính Tòa Đà Lạt",     "historical", 11.9431,  108.4395),
            ("Mê Linh Coffee Garden Đà Lạt",  "cafe",       11.8987,  108.4341),
            ("Là Việt Coffee Đà Lạt",         "cafe",       11.9426,  108.4461),
        ],
        "extra_queries": [
            ("bánh căn Đà Lạt", "restaurant"),
            ("bánh tráng nướng Đà Lạt", "fast_food"),
            ("sữa đậu nành nóng Đà Lạt", "fast_food"),
            ("lẩu gà lá é Đà Lạt", "restaurant"),
            ("cà phê view đồi Đà Lạt", "cafe"),
            ("vườn dâu tây Đà Lạt", "attraction"),
            ("khu du lịch thác Đà Lạt", "attraction"),
        ],
    },

    "da_nang": {
        "name": "Đà Nẵng",
        "bounds": {"min_lat": 15.92, "max_lat": 16.18, "min_lng": 107.92, "max_lng": 108.35},
        "center": (16.065, 108.213),
        "radius_m": 12000,
        "sight_radius_m": 28000,
        "price_multiplier": 1.2,
        "landmarks": [
            ("Cầu Rồng Đà Nẵng",             "attraction", 16.0609,  108.2270),
            ("Bà Nà Hills Đà Nẵng",           "attraction", 15.9974,  107.9892),
            ("Bãi Biển Mỹ Khê Đà Nẵng",       "attraction", 16.0565,  108.2475),
            ("Ngũ Hành Sơn Đà Nẵng",          "attraction", 15.9734,  108.2649),
            ("Bán Đảo Sơn Trà Đà Nẵng",       "attraction", 16.1060,  108.2763),
            ("Cầu Vàng Bà Nà Hills",           "attraction", 15.9996,  107.9903),
            ("Chùa Linh Ứng Sơn Trà",         "historical", 16.1036,  108.2791),
            ("Bảo Tàng Chăm Đà Nẵng",         "cultural",   16.0612,  108.2232),
            ("Chợ Hàn Đà Nẵng",               "cultural",   16.0724,  108.2239),
            ("Chợ Cồn Đà Nẵng",               "cultural",   16.0694,  108.2120),
            ("Chợ Đêm Đà Nẵng",               "cultural",   16.0676,  108.2226),
        ],
        "extra_queries": [
            ("mì Quảng Đà Nẵng", "restaurant"),
            ("bún chả cá Đà Nẵng", "restaurant"),
            ("bánh mì Đà Nẵng", "fast_food"),
            ("nem lụi Đà Nẵng", "restaurant"),
            ("bánh xèo Đà Nẵng", "restaurant"),
            ("hải sản Đà Nẵng", "restaurant"),
            ("cơm gà Đà Nẵng", "restaurant"),
            ("chè Đà Nẵng", "dessert"),
            ("cà phê view biển Đà Nẵng", "cafe"),
            ("rooftop bar Đà Nẵng", "bar"),
            ("resort gần biển Đà Nẵng", "resort"),
        ],
    },

    "hoi_an": {
        "name": "Hội An",
        "bounds": {"min_lat": 15.82, "max_lat": 15.94, "min_lng": 108.27, "max_lng": 108.40},
        "center": (15.878, 108.336),
        "radius_m": 5000,
        "sight_radius_m": 10000,
        "price_multiplier": 1.1,
        "landmarks": [
            ("Phố Cổ Hội An",                 "attraction", 15.8801,  108.3380),
            ("Chùa Cầu Hội An",               "historical", 15.8776,  108.3260),
            ("Hội Quán Phúc Kiến Hội An",     "historical", 15.8780,  108.3285),
            ("Chợ Hội An",                    "cultural",   15.8793,  108.3318),
            ("Bãi Biển Cửa Đại Hội An",       "attraction", 15.8701,  108.3753),
            ("Làng Rau Trà Quế Hội An",       "attraction", 15.9010,  108.3543),
            ("Làng Gốm Thanh Hà Hội An",      "attraction", 15.8832,  108.3049),
            ("Đảo Cù Lao Chàm",               "attraction", 15.9456,  108.5268),
            ("Bảo Tàng Gốm Sứ Hội An",        "cultural",   15.8788,  108.3261),
        ],
        "extra_queries": [
            ("cao lầu Hội An", "restaurant"),
            ("cơm gà Hội An", "restaurant"),
            ("bánh mì Hội An", "fast_food"),
            ("mì Quảng Hội An", "restaurant"),
            ("hoành thánh Hội An", "restaurant"),
            ("chè Hội An", "dessert"),
            ("cà phê phố cổ Hội An", "cafe"),
            ("homestay phố cổ Hội An", "homestay"),
            ("resort Hội An", "resort"),
        ],
    },

    "hue": {
        "name": "Huế",
        "bounds": {"min_lat": 16.35, "max_lat": 16.55, "min_lng": 107.50, "max_lng": 107.75},
        "center": (16.462, 107.598),
        "radius_m": 8000,
        "sight_radius_m": 18000,
        "price_multiplier": 1.0,
        "landmarks": [
            ("Đại Nội Huế",                   "historical", 16.4698,  107.5776),
            ("Lăng Tự Đức Huế",               "historical", 16.4567,  107.5527),
            ("Lăng Khải Định Huế",             "historical", 16.4454,  107.5791),
            ("Lăng Minh Mạng Huế",             "historical", 16.4396,  107.5543),
            ("Chùa Thiên Mụ Huế",              "historical", 16.4539,  107.5534),
            ("Cầu Trường Tiền Huế",            "attraction", 16.4693,  107.5961),
            ("Sông Hương Huế",                 "attraction", 16.4637,  107.5909),
            ("Chợ Đông Ba Huế",                "cultural",   16.4748,  107.5996),
            ("Bảo Tàng Cổ Vật Cung Đình Huế",  "cultural",   16.4621,  107.5765),
        ],
        "extra_queries": [
            ("bún bò Huế", "restaurant"),
            ("bánh khoái Huế", "restaurant"),
            ("bánh bèo Huế", "restaurant"),
            ("cơm hến Huế", "restaurant"),
            ("bánh lọc Huế", "restaurant"),
            ("chè Huế", "dessert"),
            ("cà phê Huế", "cafe"),
            ("nhà hàng ẩm thực cung đình Huế", "restaurant"),
            ("homestay Huế", "homestay"),
        ],
    },

    "nha_trang": {
        "name": "Nha Trang",
        "bounds": {"min_lat": 12.15, "max_lat": 12.35, "min_lng": 109.10, "max_lng": 109.28},
        "center": (12.238, 109.194),
        "radius_m": 10000,
        "sight_radius_m": 20000,
        "price_multiplier": 1.15,
        "landmarks": [
            ("Tháp Bà Ponagar Nha Trang",      "historical", 12.2699,  109.1948),
            ("Viện Hải Dương Học Nha Trang",   "attraction", 12.2448,  109.1945),
            ("Chùa Long Sơn Nha Trang",        "historical", 12.2479,  109.1908),
            ("Nhà Thờ Núi Nha Trang",          "historical", 12.2449,  109.1969),
            ("Bãi Biển Nha Trang",             "attraction", 12.2388,  109.1967),
            ("Bãi Dài Nha Trang",              "attraction", 12.0866,  109.0978),
            ("Đảo Hòn Mun Nha Trang",          "attraction", 12.1700,  109.2855),
            ("Chợ Đầm Nha Trang",              "cultural",   12.2461,  109.1905),
            ("Vinpearl Land Nha Trang",        "attraction", 12.2220,  109.2102),
        ],
        "extra_queries": [
            ("bún cá Nha Trang", "restaurant"),
            ("bánh canh chả cá Nha Trang", "restaurant"),
            ("hải sản Nha Trang", "restaurant"),
            ("nem nướng Nha Trang", "restaurant"),
            ("bún sứa Nha Trang", "restaurant"),
            ("gỏi cá mai Nha Trang", "restaurant"),
            ("chè Nha Trang", "dessert"),
            ("cà phê biển Nha Trang", "cafe"),
            ("bar biển Nha Trang", "bar"),
            ("resort Nha Trang", "resort"),
        ],
    },

    "ha_noi": {
        "name": "Hà Nội",
        "bounds": {"min_lat": 20.90, "max_lat": 21.15, "min_lng": 105.70, "max_lng": 106.00},
        "center": (21.025, 105.834),
        "radius_m": 10000,
        "sight_radius_m": 18000,
        "price_multiplier": 1.3,
        "landmarks": [
            ("Hồ Hoàn Kiếm Hà Nội",           "attraction", 21.0285,  105.8542),
            ("Văn Miếu Quốc Tử Giám Hà Nội",  "historical", 21.0274,  105.8355),
            ("Lăng Hồ Chí Minh Hà Nội",       "historical", 21.0369,  105.8348),
            ("Nhà Hát Lớn Hà Nội",             "historical", 21.0244,  105.8573),
            ("Hồ Tây Hà Nội",                  "attraction", 21.0518,  105.8248),
            ("Bảo Tàng Dân Tộc Học Hà Nội",    "cultural",   21.0377,  105.7990),
            ("Phố Cổ Hà Nội",                  "attraction", 21.0340,  105.8479),
            ("Chùa Trấn Quốc Hà Nội",          "historical", 21.0464,  105.8363),
            ("Chợ Đồng Xuân Hà Nội",           "cultural",   21.0374,  105.8462),
            ("Cầu Long Biên Hà Nội",           "attraction", 21.0438,  105.8535),
            ("Bảo Tàng Lịch Sử Hà Nội",        "cultural",   21.0243,  105.8574),
            ("Phố Đi Bộ Hồ Gươm Hà Nội",      "attraction", 21.0287,  105.8527),
        ],
        "extra_queries": [
            ("bún chả Hà Nội", "restaurant"),
            ("phở Hà Nội", "restaurant"),
            ("bún riêu cua Hà Nội", "restaurant"),
            ("bánh cuốn Hà Nội", "restaurant"),
            ("chả cá Hà Nội", "restaurant"),
            ("cà phê trứng Hà Nội", "cafe"),
            ("cà phê phố cổ Hà Nội", "cafe"),
            ("bia hơi Hà Nội", "bar"),
            ("kem Tràng Tiền Hà Nội", "dessert"),
            ("xôi Hà Nội", "fast_food"),
            ("bánh mì Hà Nội", "fast_food"),
            ("homestay Hà Nội phố cổ", "homestay"),
            ("khách sạn Hoàn Kiếm", "hotel"),
        ],
    },

    "sai_gon": {
        "name": "Hồ Chí Minh",
        "bounds": {"min_lat": 10.60, "max_lat": 10.90, "min_lng": 106.55, "max_lng": 106.90},
        "center": (10.762, 106.683),
        "radius_m": 12000,
        "sight_radius_m": 22000,
        "price_multiplier": 1.4,
        "landmarks": [
            ("Nhà Thờ Đức Bà Sài Gòn",        "historical", 10.7797,  106.6990),
            ("Dinh Độc Lập Sài Gòn",           "historical", 10.7772,  106.6952),
            ("Bảo Tàng Chiến Tranh Sài Gòn",   "cultural",   10.7794,  106.6924),
            ("Chợ Bến Thành Sài Gòn",          "cultural",   10.7726,  106.6980),
            ("Phố Đi Bộ Nguyễn Huệ",          "attraction", 10.7738,  106.7039),
            ("Bưu Điện Trung Tâm Sài Gòn",     "historical", 10.7797,  106.6993),
            ("Chùa Ngọc Hoàng Sài Gòn",        "historical", 10.7895,  106.6967),
            ("Bến Nhà Rồng Sài Gòn",           "historical", 10.7688,  106.7044),
            ("Phố Tây Bùi Viện Sài Gòn",       "attraction", 10.7680,  106.6938),
            ("Bảo Tàng Mỹ Thuật Sài Gòn",      "cultural",   10.7743,  106.6984),
            ("Chợ An Đông Sài Gòn",            "cultural",   10.7563,  106.6654),
            ("Công Viên 23-9 Sài Gòn",         "attraction", 10.7723,  106.6975),
        ],
        "extra_queries": [
            ("cơm tấm Sài Gòn", "restaurant"),
            ("hủ tiếu Sài Gòn", "restaurant"),
            ("bánh mì Sài Gòn", "fast_food"),
            ("phở Sài Gòn", "restaurant"),
            ("bún thịt nướng Sài Gòn", "restaurant"),
            ("lẩu Thái Sài Gòn", "restaurant"),
            ("quán ăn đêm Sài Gòn", "restaurant"),
            ("cà phê vợt Sài Gòn", "cafe"),
            ("cà phê sân thượng Sài Gòn", "cafe"),
            ("rooftop bar Sài Gòn", "bar"),
            ("kem dừa Sài Gòn", "dessert"),
            ("chè Sài Gòn", "dessert"),
            ("homestay quận 1 Sài Gòn", "homestay"),
            ("khách sạn quận 1 Sài Gòn", "hotel"),
        ],
    },
}

# ============================================================
# GENERIC QUERIES — áp dụng cho mọi thành phố
# ============================================================
GENERIC_QUERIES = [
    ("nhà hàng",         "restaurant"), ("quán ăn ngon",      "restaurant"),
    ("lẩu nướng",        "restaurant"), ("bbq",               "restaurant"),
    ("buffet",           "restaurant"), ("quán bún phở",      "restaurant"),
    ("quán cơm",         "restaurant"), ("quán chay",         "restaurant"),
    ("quán cafe",        "cafe"),       ("coffee",            "cafe"),
    ("trà sữa",          "cafe"),       ("tiệm bánh mì",      "bakery"),
    ("tiệm bánh ngọt",   "bakery"),     ("kem",               "dessert"),
    ("chè",              "dessert"),    ("ăn vặt",            "fast_food"),
    ("quán nhậu",        "bar"),        ("bar",               "bar"),
    ("khách sạn",        "hotel"),      ("hotel",             "hotel"),
    ("homestay",         "homestay"),   ("resort",            "resort"),
    ("nhà nghỉ",         "homestay"),   ("khu du lịch",       "attraction"),
    ("công viên",        "attraction"), ("bảo tàng",          "cultural"),
    ("chợ đêm",          "cultural"),   ("nhà thờ",           "historical"),
    ("chùa",             "historical"), ("khách sạn 4 sao",   "hotel"),
    ("boutique hotel",   "hotel"),
]

# ============================================================
# THÔNG SỐ
# ============================================================
LANDMARK_TOP_N          = 8
DUPLICATE_DISTANCE_METERS = 100
SIGHT_CATEGORIES = ("attraction", "historical", "cultural")
START_ONLY       = ("historical", "cultural")

# ============================================================
# FILTER
# ============================================================
def nfc(s):
    return unicodedata.normalize("NFC", s or "").lower()

BLACKLIST_RE = re.compile(
    r"(sơn nước|điện nước|thợ điện|nhà máy nước|thiết bị|vật liệu|xây dựng|nội thất|"
    r"cho thuê|thuê xe|giặt|sửa chữa|yoga|gym|nha khoa|bệnh viện|phòng khám|"
    r"sen đá|cây cảnh|bất động sản|karaoke|thú cưng|sofa|nệm|"
    r"thiết kế|thi công|nguyên liệu|đại lý|phân phối|"
    r"tattoo|ubnd|hợp tác xã|cắm trại|camping|"
    r"mobifone|viettel|vinaphone|moneygram|ngân hàng|\batm\b|nr gđ|"
    r"bida|billiard|golf|\bpet\b|nail|tóc|cắt tóc|chụp hình studio|"
    # Các sub-place / cơ sở hạ tầng không phải địa điểm du lịch
    r"bãi đỗ xe|bãi giữ xe|bãi xe|nhà giữ xe|trạm xăng|trạm điện|"
    r"bưu điện|bưu cục|bưu chính|"
    r"\bmáy\b|thiết bị máy|máy móc|"
    r"căn hộ|chung cư|tòa nhà|văn phòng|trụ sở|công ty|"
    r"phường \w+|xã \w+|thôn \w+|tổ dân phố|"  # tên đơn vị hành chính
    r"hầm rượu|hầm để xe|"
    r"trường học|trường tiểu học|trường thpt|trường đại học|"
    r"siêu thị|cửa hàng tiện lợi|circle k|7-eleven|ministop|"
    r"hội đồng|ủy ban|chi cục|sở \w+|phòng \w+ huyện)"
)

NOT_FOR_SIGHTS = re.compile(
    r"(cafe|coffee|cà phê|nhà hàng|quán|ẩm thực|homestay|khách sạn|hotel|villa|resort|công ty|tour)"
)

CATEGORY_NAME_HINTS = {
    "hotel":     ["khách sạn", "hotel"],
    "homestay":  ["homestay", "nhà nghỉ", "hostel", "motel"],
    "resort":    ["resort", "villa", "khu nghỉ", "nghỉ dưỡng"],
    "historical":["nhà thờ", "chùa", "đình", "đền", "dinh", "lăng", "ga", "biệt thự",
                  "đại nội", "thành", "hội quán", "bảo tháp"],
    "cultural":  ["bảo tàng", "chợ", "museum", "hội quán"],
    "attraction":["thác", "hồ", "vườn", "khu du lịch", "đồi", "núi", "tham quan",
                  "cảnh", "thiền viện", "công viên", "suối", "thung lũng",
                  "quảng trường", "đường hầm", "cáp treo", "trang trại", "đèo", "làng",
                  "bãi biển", "biển", "cầu", "đảo", "bán đảo", "phố cổ",
                  "phố đi bộ", "sông", "bến"],
}

GENERIC_TOKENS = {
    "nhà","hàng","quán","ăn","ngon","cơm","nhậu","chay","cafe","coffee","cà","phê",
    "bar","pub","khách","sạn","hotel","homestay","resort","villa","nghỉ","bánh","mì",
    "tiệm","buffet","lẩu","nướng","bbq","luxury","thức","gần","24h","yes",
    "giá","rẻ","đẹp","view","kem","chè","trà","sữa","vặt",
    "du","lịch","khu","điểm","tham","quan","dưỡng","biệt","thự",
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
    if category in START_ONLY:
        return any(starts_with_word(n, h) for h in hints)
    return any(has_word(n, h) for h in hints)

def is_junk(name, category, city_tokens, strict=True):
    if not name:
        return False
    n = nfc(name)
    if BLACKLIST_RE.search(n):
        return True
    if not strict:
        return False
    if re.match(r"du lịch(?!\w)", n):
        return True
    if is_generic_name(name, city_tokens):
        return True
    return not passes_category_filter(name, category)

# ============================================================
# HELPER
# ============================================================
def ntext(s):
    return " ".join((s or "").lower().strip().split())

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dlng/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

def is_inside(lat, lng, b):
    return b["min_lat"] <= lat <= b["max_lat"] and b["min_lng"] <= lng <= b["max_lng"]

def is_duplicate(place, existing):
    n = ntext(place["name"])
    sight = place["category"] in SIGHT_CATEGORIES
    for e in existing:
        en = ntext(e["name"])
        d = haversine(place["latitude"], place["longitude"], e["latitude"], e["longitude"])
        if sight and e["category"] in SIGHT_CATEGORIES:
            if n == en or (d <= 500 and (n in en or en in n)):
                return True
        elif d <= DUPLICATE_DISTANCE_METERS and (n == en or n in en or en in n):
            return True
    return False

def get_json(url, params, tries=3):
    for i in range(tries):
        try:
            r = requests.get(url, params=params, timeout=30)
            if r.status_code == 429:
                w = 2 * (i + 1)
                print(f"  [429] retry in {w}s")
                time.sleep(w)
                continue
            r.raise_for_status()
            return r.json()
        except requests.RequestException as e:
            print(f"  [HTTP error attempt {i+1}] {e}")
            time.sleep(1)
    return None

def search_places(query, size=10):
    params = {"apikey": API_KEY, "text": query, "display_type": 5, "size": size, "limit": size}
    try:
        data = get_json(SEARCH_URL, params)
        if data is None:
            return []
        if isinstance(data, list):
            return data
        for key in ("data", "results", "items"):
            if isinstance(data.get(key), list):
                return data[key]
    except Exception as e:
        print(f"  [Error] search '{query}': {e}")
    return []

def get_place_detail(ref_id):
    try:
        data = get_json(PLACE_URL, {"apikey": API_KEY, "refid": ref_id})
        if data is None:
            return {}
        if isinstance(data, dict):
            return data.get("data", data) if isinstance(data.get("data"), dict) else data
    except Exception as e:
        print(f"  [Error] detail {ref_id}: {e}")
    return {}

# ============================================================
# GIÁ ƯỚC TÍNH
# ============================================================
PRICES = {
    "restaurant": (2, 120_000), "cafe":      (2,  70_000),
    "bakery":     (1,  50_000), "dessert":   (1,  45_000),
    "fast_food":  (1,  40_000), "bar":       (3, 200_000),
    "hotel":      (3, 800_000), "homestay":  (1, 350_000),
    "resort":     (4, 1_500_000),
    "attraction": (1,  50_000), "historical":(1,       0),
    "cultural":   (1,       0),
}

def get_price_info(category, multiplier):
    level, price = PRICES.get(category, (2, 100_000))
    return level, int(round(price * multiplier / 1_000) * 1_000)

# ============================================================
# FETCH LANDMARK — dùng tọa độ Google Maps hardcoded
# Vietmap API chỉ dùng để lấy tên chính thức + địa chỉ
# ============================================================
def fetch_landmark(query, category, lat_fixed, lng_fixed, cfg, city_tokens, seen_refs, all_places):
    """
    Tên + tọa độ đều hardcoded — chính xác 100%.
    Vietmap API chỉ hỏi để lấy địa chỉ. Tên API trả về
    PHẢI khớp các từ khóa chính của query mới dùng, không thì
    dùng tên query đã làm sạch (bỏ tên thành phố ở cuối).

    Tại sao không dùng tên API?
      Query "Bảo Tàng Chăm Đà Nẵng" → API trả "Bãi Đỗ Xe Bảo Tàng Chăm"
      Query "Chợ Hàn Đà Nẵng"       → API trả "Mắm Dì Cẩn Chợ Hàn"
      Query "Cầu Vàng Bà Nà Hills"  → API trả "Hầm Rượu Vang Bà Nà Hills"
    """
    city_name = cfg["name"]
    level, price = get_price_info(category, cfg["price_multiplier"])

    # Tên chuẩn = query bỏ tên thành phố ở cuối
    clean_name = query
    for suffix in [f" {city_name}", f", {city_name}"]:
        if clean_name.endswith(suffix):
            clean_name = clean_name[: -len(suffix)].strip()

    # Từ khóa quan trọng từ query (bỏ stopwords)
    STOPWORDS = {"đà", "nẵng", "lạt", "nội", "hội", "an", "huế", "trang", "nha",
                 "sài", "gòn", "hồ", "chí", "minh", "thành", "phố", "tại", "ở"}
    key_words = {w for w in re.findall(r"\w+", nfc(query)) if w not in STOPWORDS and len(w) > 2}

    best_address = ""

    # Chỉ hỏi API để lấy địa chỉ
    results = search_places(query, size=LANDMARK_TOP_N)
    time.sleep(0.65)

    for result in results:
        ref_id = result.get("ref_id") or result.get("refid") or result.get("id")
        if not ref_id or ref_id in seen_refs:
            continue
        pre_name = result.get("name", "")
        if not pre_name:
            continue

        # Kiểm tra tên API có khớp từ khoá quan trọng không
        api_words = set(re.findall(r"\w+", nfc(pre_name)))
        overlap = key_words & api_words
        if not overlap:
            # Tên API không liên quan gì tới query → bỏ qua
            continue

        seen_refs.add(ref_id)
        time.sleep(0.5)
        detail  = get_place_detail(ref_id)
        addr    = detail.get("address") or result.get("address", "")
        if addr:
            best_address = addr
            break

    place = {
        "name":        clean_name,          # ← tên hardcoded, không bị API ghi đè
        "category":    category,
        "city":        city_name,
        "address":     best_address,
        "latitude":    lat_fixed,           # ← tọa độ Google Maps, chính xác
        "longitude":   lng_fixed,
        "priceLevel":  level,
        "avgPriceVnd": price,
        "description": f"{clean_name} - {category.replace('_', ' ')} tại {city_name}.",
    }

    if is_duplicate(place, all_places):
        print(f"  SKIP [dup-landmark]: {clean_name}")
        return None

    all_places.append(place)
    print(f"  ADD [landmark] {clean_name}  ({lat_fixed}, {lng_fixed})")
    return place


# ============================================================
# FETCH GENERIC QUERY — chọn kết quả tốt nhất trong top N
# ============================================================
def fetch_generic(query, category, cfg, city_tokens, seen_refs, all_places):
    """
    Không blind-pick top 1.
    Lấy top 10 → lọc bbox → chọn cái tên khớp query nhất + không phải junk.
    """
    city_name  = cfg["name"]
    level, price = get_price_info(category, cfg["price_multiplier"])

    results = search_places(query, size=10)
    time.sleep(0.65)

    # Score từng kết quả: ưu tiên tên khớp query + category hint đúng
    query_words = set(re.findall(r"\w+", nfc(query)))

    candidates = []
    for result in results:
        ref_id = result.get("ref_id") or result.get("refid") or result.get("id")
        if not ref_id or ref_id in seen_refs:
            continue
        pre_name = result.get("name", "")
        if not pre_name or is_junk(pre_name, category, city_tokens, strict=True):
            continue
        # Sơ bộ score theo chữ khớp tên
        name_words = set(re.findall(r"\w+", nfc(pre_name)))
        overlap = len(query_words & name_words)
        candidates.append((overlap, result, ref_id, pre_name))

    # Sắp xếp theo score giảm dần
    candidates.sort(key=lambda x: x[0], reverse=True)

    for _, result, ref_id, pre_name in candidates:
        seen_refs.add(ref_id)
        time.sleep(0.5)
        detail  = get_place_detail(ref_id)
        name    = detail.get("name") or pre_name
        if not name:
            continue

        if is_junk(name, category, city_tokens, strict=True):
            print(f"  SKIP [junk]: {name}")
            continue

        lat = detail.get("lat") or result.get("lat")
        lng = detail.get("lng") or result.get("lng")
        if lat is None or lng is None:
            continue
        lat, lng = float(lat), float(lng)

        # Kiểm tra bbox + radius
        if not is_inside(lat, lng, cfg["bounds"]):
            print(f"  SKIP [outside]: {name}")
            continue
        radius = cfg["sight_radius_m"] if category in SIGHT_CATEGORIES else cfg["radius_m"]
        if haversine(lat, lng, *cfg["center"]) > radius:
            print(f"  SKIP [far]: {name}")
            continue

        address = detail.get("address") or result.get("address", "")
        place = {
            "name":        name,
            "category":    category,
            "city":        city_name,
            "address":     address,
            "latitude":    lat,
            "longitude":   lng,
            "priceLevel":  level,
            "avgPriceVnd": price,
            "description": f"{name} - {category.replace('_', ' ')} tại {city_name}.",
        }

        if is_duplicate(place, all_places):
            print(f"  SKIP [dup]: {name}")
            continue

        all_places.append(place)
        print(f"  ADD [{category}]: {name}")
        return place

    return None

# ============================================================
# RESUME SUPPORT
# ============================================================
def load_progress(pf):
    if os.path.exists(pf):
        with open(pf, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"done_queries": [], "seen_refs": [], "count": 0}

def save_progress(pf, done, seen_refs, count):
    with open(pf, "w", encoding="utf-8") as f:
        json.dump({"done_queries": list(done), "seen_refs": list(seen_refs), "count": count}, f, ensure_ascii=False)

# ============================================================
# FETCH 1 THÀNH PHỐ
# ============================================================
def fetch_city(key, cfg, out_dir, resume=False):
    city_name    = cfg["name"]
    city_tokens  = set(re.findall(r"\w+", nfc(city_name)))

    out_file      = os.path.join(out_dir, f"places_seed_{key}.csv")
    lock_file     = out_file + ".lock"
    progress_file = out_file + ".progress.json"
    tmp_file      = out_file + ".tmp"

    if os.path.exists(lock_file):
        print(f"  Lock file tồn tại: {lock_file}")
        print("  Nếu không có tiến trình nào đang chạy, xóa lock rồi thêm --resume.")
        return 0

    if os.path.exists(out_file) and not resume:
        shutil.copy(out_file, f"{out_file}.{int(time.time())}.bak")

    prog      = load_progress(progress_file) if resume else {"done_queries": [], "seen_refs": [], "count": 0}
    done_set  = set(prog["done_queries"])
    seen_refs = set(prog["seen_refs"])
    all_places = []

    if resume and os.path.exists(out_file):
        with open(out_file, "r", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                try:
                    row["latitude"]  = float(row["latitude"])
                    row["longitude"] = float(row["longitude"])
                    all_places.append(row)
                except Exception:
                    pass
        print(f"  Resume: {len(all_places)} địa điểm từ file cũ")

    open(lock_file, "w").close()
    fieldnames = ["name","category","city","address","latitude","longitude",
                  "priceLevel","avgPriceVnd","description"]

    print(f"\n{'='*64}")
    print(f"  {city_name}  (key={key})")
    print(f"{'='*64}")

    write_mode = "a" if (resume and os.path.exists(out_file)) else "w"
    write_target = out_file if write_mode == "a" else tmp_file

    try:
        with open(write_target, write_mode, newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            if write_mode == "w":
                writer.writeheader()

            # --- LANDMARKS (tọa độ hardcoded) ---
            print(f"\n--- Landmarks ({len(cfg.get('landmarks', []))}) ---")
            for lm in cfg.get("landmarks", []):
                query, category, lat_fixed, lng_fixed = lm
                key_q = f"LM:{query}"
                if key_q in done_set:
                    continue
                print(f"\n  Landmark: {query}")
                place = fetch_landmark(query, category, lat_fixed, lng_fixed,
                                       cfg, city_tokens, seen_refs, all_places)
                if place:
                    writer.writerow(place)
                    f.flush()
                done_set.add(key_q)
                save_progress(progress_file, done_set, seen_refs, len(all_places))

            # --- GENERIC QUERIES ---
            print(f"\n--- Generic queries ({len(GENERIC_QUERIES)}) ---")
            for q, c in GENERIC_QUERIES:
                full_q = f"{q} {city_name}"
                if full_q in done_set:
                    continue
                print(f"\n  Generic: {full_q!r}")
                place = fetch_generic(full_q, c, cfg, city_tokens, seen_refs, all_places)
                if place:
                    writer.writerow(place)
                    f.flush()
                done_set.add(full_q)
                save_progress(progress_file, done_set, seen_refs, len(all_places))

            # --- EXTRA QUERIES (đặc sản địa phương) ---
            extras = cfg.get("extra_queries", [])
            print(f"\n--- Extra queries ({len(extras)}) ---")
            for q, c in extras:
                if q in done_set:
                    continue
                print(f"\n  Extra: {q!r}")
                place = fetch_generic(q, c, cfg, city_tokens, seen_refs, all_places)
                if place:
                    writer.writerow(place)
                    f.flush()
                done_set.add(q)
                save_progress(progress_file, done_set, seen_refs, len(all_places))

        if write_mode == "w":
            os.replace(tmp_file, out_file)

        if os.path.exists(progress_file):
            os.remove(progress_file)

        print(f"\n  {city_name}: {len(all_places)} địa điểm → {out_file}")

    except KeyboardInterrupt:
        print(f"\n  Bị ngắt! Chạy lại với --resume để tiếp tục.")
    finally:
        for f_path in [lock_file]:
            if os.path.exists(f_path):
                os.remove(f_path)
        if write_mode == "w" and os.path.exists(tmp_file):
            os.remove(tmp_file)

    return len(all_places)

# ============================================================
# MAIN
# ============================================================
def main():
    args = sys.argv[1:]

    if not args or "--help" in args or "-h" in args:
        print(__doc__)
        sys.exit(0)

    if "--list" in args:
        print("Thành phố hỗ trợ:")
        for k, v in CITIES.items():
            lm = len(v.get("landmarks", []))
            ex = len(v.get("extra_queries", []))
            print(f"  {k:<12} → {v['name']}  ({lm} landmarks hardcoded, {ex} extra queries)")
        sys.exit(0)

    if not API_KEY:
        raise RuntimeError("Không tìm thấy VIETMAP_API_KEY trong .env")

    resume    = "--resume" in args
    fetch_all = "--all"    in args
    city_keys = [a for a in args if not a.startswith("--")]

    out_dir = os.path.join(PROJECT_ROOT, "database")
    os.makedirs(out_dir, exist_ok=True)

    if fetch_all:
        targets = list(CITIES.keys())
        print(f"Fetch tất cả {len(targets)} thành phố: {', '.join(targets)}")
    elif city_keys:
        bad = [k for k in city_keys if k not in CITIES]
        if bad:
            print(f"Không nhận ra: {bad}")
            print("Dùng --list để xem danh sách.")
            sys.exit(1)
        targets = city_keys
    else:
        print("Phải chỉ định city_key hoặc --all")
        print(__doc__)
        sys.exit(1)

    total = 0
    for k in targets:
        n = fetch_city(k, CITIES[k], out_dir, resume=resume)
        total += n or 0

    print(f"\nHoàn tất! Tổng {total} địa điểm cho {len(targets)} thành phố.")

if __name__ == "__main__":
    main()