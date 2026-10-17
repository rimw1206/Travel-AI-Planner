"""Test toa do Vietmap API so voi Google Maps"""
import os, requests
from dotenv import load_dotenv

load_dotenv("backend/.env")

API_KEY    = os.getenv("VIETMAP_API_KEY")
SEARCH_URL = "https://maps.vietmap.vn/api/search/v4"
PLACE_URL  = "https://maps.vietmap.vn/api/place/v4"

# Cac landmark kiem tra - voi toa do Google Maps de so sanh
CHECKPOINTS = [
    {"name": "Ho Xuan Huong Da Lat",      "google_lat": 11.9388,  "google_lng": 108.4378},
    {"name": "Thac Datanla Da Lat",        "google_lat": 11.9104,  "google_lng": 108.4473},
    {"name": "Cau Rong Da Nang",           "google_lat": 16.0609,  "google_lng": 108.2270},
    {"name": "Ngu Hanh Son Da Nang",       "google_lat": 15.9734,  "google_lng": 108.2649},
    {"name": "Pho co Hoi An",              "google_lat": 15.8801,  "google_lng": 108.3380},
    {"name": "Chua Thien Mu Hue",          "google_lat": 16.4539,  "google_lng": 107.5534},
    {"name": "Thap Ba Ponagar Nha Trang",  "google_lat": 12.2699,  "google_lng": 109.1948},
    {"name": "Ho Hoan Kiem Ha Noi",        "google_lat": 21.0285,  "google_lng": 105.8542},
]

import math
def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dlng/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

print("=" * 80)
print(f"{'Landmark':<35} {'VM lat':>10} {'VM lng':>11} {'Delta(m)':>10}  {'OK?':>5}")
print("=" * 80)

errors = []
for cp in CHECKPOINTS:
    try:
        r = requests.get(SEARCH_URL, params={
            "apikey": API_KEY, "text": cp["name"], "size": 3
        }, timeout=15)
        data = r.json()
        results = data if isinstance(data, list) else data.get("data", data.get("results", []))
        if not results:
            print(f"  {cp['name']:<35} NO RESULTS")
            continue

        top = results[0]
        ref = top.get("ref_id") or top.get("refid") or top.get("id")

        # Lay detail de co toa do chinh xac
        lat = top.get("lat")
        lng = top.get("lng")

        if ref:
            d = requests.get(PLACE_URL, params={"apikey": API_KEY, "refid": ref}, timeout=15).json()
            detail = d.get("data", d)
            lat = detail.get("lat") or lat
            lng = detail.get("lng") or lng

        if lat is None or lng is None:
            print(f"  {cp['name']:<35} NO COORDS")
            continue

        lat, lng = float(lat), float(lng)
        delta = haversine(lat, lng, cp["google_lat"], cp["google_lng"])
        ok = "OK" if delta <= 500 else "SAI"
        if ok == "SAI":
            errors.append((cp["name"], delta))

        print(f"  {cp['name']:<35} {lat:>10.5f} {lng:>11.5f} {delta:>10.0f}m  {ok:>5}")

        import time; time.sleep(0.8)

    except Exception as e:
        print(f"  {cp['name']:<35} ERROR: {e}")

print("=" * 80)
if errors:
    print(f"\nSAI lech > 500m: {len(errors)} diem")
    for name, d in errors:
        print(f"  - {name}: {d:.0f}m")
else:
    print("\nTat ca toa do lech < 500m so voi Google Maps - chinh xac!")
