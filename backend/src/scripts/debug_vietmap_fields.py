"""
Kiem tra Vietmap place detail tra ve nhung field gi
-> Tim xem co field nao biet dia diem dong cua khong
"""
import os, requests, json
from dotenv import load_dotenv

load_dotenv("backend/.env")
API_KEY    = os.getenv("VIETMAP_API_KEY")
SEARCH_URL = "https://maps.vietmap.vn/api/search/v4"
PLACE_URL  = "https://maps.vietmap.vn/api/place/v4"

# Test voi Soowon BBQ Da Nang - user bao bi dong vinh vien
queries = [
    "Soowon BBQ Da Nang",
    "Buffet lau nuong Da Nang",
]

for q in queries:
    print(f"\n=== SEARCH: {q} ===")
    r = requests.get(SEARCH_URL,
        params={"apikey": API_KEY, "text": q, "size": 3},
        timeout=15)
    results = r.json()
    if isinstance(results, dict):
        results = results.get("data", results.get("results", []))

    for res in results[:2]:
        ref = res.get("ref_id") or res.get("refid") or res.get("id")
        print(f"  name={res.get('name')} | ref={ref}")
        # In ALL fields tu search result
        print(f"  search fields: {list(res.keys())}")
        for k, v in res.items():
            if k not in ("name", "ref_id", "refid", "id", "lat", "lng"):
                print(f"    {k}: {v}")

        if ref:
            import time; time.sleep(0.8)
            d = requests.get(PLACE_URL,
                params={"apikey": API_KEY, "refid": ref}, timeout=15).json()
            detail = d.get("data", d) if isinstance(d.get("data"), dict) else d
            print(f"  detail fields: {list(detail.keys())}")
            # In het cac field de tim "status", "closed", "open", v.v.
            for k, v in detail.items():
                print(f"    {k}: {v}")
        print()
