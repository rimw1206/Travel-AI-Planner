"""Kiem tra toa do cu the tu CSV"""
import math, requests

def haversine(lat1, lng1, lat2, lng2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin(math.radians(lat2-lat1)/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(math.radians(lng2-lng1)/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

# Row can kiem tra
csv_lat = 16.040279
csv_lng = 108.220503
name    = "Soowon Bbq Da Nang"

# Dung Nominatim (OpenStreetMap) de tim toa do that - mien phi, khong can API key
r = requests.get(
    "https://nominatim.openstreetmap.org/search",
    params={"q": "Soowon BBQ Da Nang Vietnam", "format": "json", "limit": 3},
    headers={"User-Agent": "travel-ai-planner-check/1.0"},
    timeout=10
)
results = r.json()
print(f"Nominatim (OSM) results for '{name}':")
for x in results:
    osm_lat = float(x["lat"])
    osm_lng = float(x["lon"])
    delta   = haversine(csv_lat, csv_lng, osm_lat, osm_lng)
    print(f"  display_name = {x['display_name'][:80]}")
    print(f"  osm lat={osm_lat}, lng={osm_lng}")
    print(f"  CSV lat={csv_lat}, lng={csv_lng}")
    print(f"  Lech = {delta:.0f}m")
    print()

# Cung kiem tra voi Google Maps static
# (chi dung reverse geocode de xem ward)
r2 = requests.get(
    "https://nominatim.openstreetmap.org/reverse",
    params={"lat": csv_lat, "lon": csv_lng, "format": "json"},
    headers={"User-Agent": "travel-ai-planner-check/1.0"},
    timeout=10
)
rev = r2.json()
print(f"Reverse geocode tai ({csv_lat}, {csv_lng}):")
print(f"  => {rev.get('display_name', 'N/A')[:120]}")
