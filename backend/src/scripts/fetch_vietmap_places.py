import csv
import os
import time
import math
import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("VIETMAP_API_KEY")

SEARCH_URL = "https://maps.vietmap.vn/api/search/v4"
PLACE_URL = "https://maps.vietmap.vn/api/place/v4"

# Output vào đúng thư mục database/ của project
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUTPUT_FILE = os.path.join(PROJECT_ROOT, "database", "places_seed.csv")

# =========================
# CONFIG
# =========================

CITY = "Da Lat"

SEARCHES = [
    "restaurant Da Lat",
    "cafe Da Lat",
    "bakery Da Lat",
    "fast food Da Lat",
    "dessert Da Lat",
    "bar Da Lat",
]

# Phạm vi tương đối của Đà Lạt
DALAT_BOUNDS = {
    "min_lat": 11.85,
    "max_lat": 12.05,
    "min_lng": 108.35,
    "max_lng": 108.60,
}

DUPLICATE_DISTANCE_METERS = 100


# =========================
# HELPER
# =========================

def normalize_text(text):
    if not text:
        return ""
    return " ".join(text.lower().strip().split())


def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    lat1 = math.radians(lat1)
    lat2 = math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def is_inside_dalat(lat, lng):
    return (
        DALAT_BOUNDS["min_lat"] <= lat <= DALAT_BOUNDS["max_lat"]
        and DALAT_BOUNDS["min_lng"] <= lng <= DALAT_BOUNDS["max_lng"]
    )


def is_duplicate(place, existing_places):
    name = normalize_text(place["name"])
    for existing in existing_places:
        existing_name = normalize_text(existing["name"])
        distance = haversine(
            place["latitude"], place["longitude"],
            existing["latitude"], existing["longitude"],
        )
        if name == existing_name and distance <= DUPLICATE_DISTANCE_METERS:
            return True
        if distance <= 30:
            return True
    return False


# =========================
# API
# =========================

def search_places(query):
    params = {
        "apikey": API_KEY,
        "text": query,
        "display_type": 5,
    }
    response = requests.get(SEARCH_URL, params=params, timeout=30)
    response.raise_for_status()
    data = response.json()
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ["data", "results", "items"]:
            if isinstance(data.get(key), list):
                return data[key]
    return []


def get_place_detail(ref_id):
    params = {
        "apikey": API_KEY,
        "refid": ref_id,
    }
    response = requests.get(PLACE_URL, params=params, timeout=30)
    response.raise_for_status()
    data = response.json()
    if isinstance(data, dict):
        if isinstance(data.get("data"), dict):
            return data["data"]
        return data
    return {}


# =========================
# PRICE
# =========================

def get_price_info(category):
    category = category.lower()
    if category == "restaurant":
        return 2, 120000
    if category == "cafe":
        return 2, 70000
    if category == "bakery":
        return 1, 50000
    if category == "fast_food":
        return 1, 60000
    if category == "dessert":
        return 1, 50000
    if category == "bar":
        return 3, 200000
    return 2, 100000


# =========================
# MAIN
# =========================

def main():
    if not API_KEY:
        raise RuntimeError("Không tìm thấy VIETMAP_API_KEY trong file .env")

    all_places = []

    print("====================================")
    print("VIETMAP SEED")
    print("City:", CITY)
    print("Output:", OUTPUT_FILE)
    print("====================================")

    for category_query in SEARCHES:
        print()
        print("Searching:", category_query)
        results = search_places(category_query)
        print("Search results:", len(results))

        for result in results:
            ref_id = (
                result.get("ref_id")
                or result.get("refid")
                or result.get("id")
            )
            if not ref_id:
                continue

            try:
                detail = get_place_detail(ref_id)
                name = detail.get("name") or result.get("name")
                address = detail.get("address") or result.get("address") or ""
                lat = detail.get("lat")
                lng = detail.get("lng")

                if not name or lat is None or lng is None:
                    continue

                lat = float(lat)
                lng = float(lng)

                if not is_inside_dalat(lat, lng):
                    print("SKIP outside Da Lat:", name, lat, lng)
                    continue

                # Category mapping
                if "restaurant" in category_query:
                    category = "restaurant"
                elif "cafe" in category_query:
                    category = "cafe"
                elif "bakery" in category_query:
                    category = "bakery"
                elif "fast food" in category_query:
                    category = "fast_food"
                elif "dessert" in category_query:
                    category = "dessert"
                elif "bar" in category_query:
                    category = "bar"
                else:
                    category = "other"

                price_level, avg_price = get_price_info(category)

                # City chuẩn hóa thành "Đà Lạt" thay vì "Tỉnh Lâm Đồng"
                place = {
                    "name": name,
                    "category": category,
                    "city": "Đà Lạt",
                    "address": address,
                    "latitude": lat,
                    "longitude": lng,
                    "priceLevel": price_level,
                    "avgPriceVnd": avg_price,
                    "description": f"{name} - {category.replace('_', ' ')} tại Đà Lạt.",
                }

                if is_duplicate(place, all_places):
                    print("DUPLICATE:", name)
                    continue

                all_places.append(place)
                print("ADD:", name)

            except Exception as e:
                print("ERROR:", ref_id, e)

            time.sleep(0.1)

    # =========================
    # SAVE CSV
    # =========================
    fieldnames = [
        "name", "category", "city", "address",
        "latitude", "longitude", "priceLevel",
        "avgPriceVnd", "description",
    ]

    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)

    with open(OUTPUT_FILE, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(all_places)

    print()
    print("====================================")
    print("DONE")
    print("Total places:", len(all_places))
    print("Output:", OUTPUT_FILE)
    print("====================================")


if __name__ == "__main__":
    main()
