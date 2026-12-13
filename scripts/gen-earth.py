# Re-creates the pre-rendered Earth textures in public/earth/ (only needed if earthPaint.js changes).
# 1) npm run dev   2) pip install playwright && playwright install chromium   3) python scripts/gen-earth.py
import base64, os
from playwright.sync_api import sync_playwright
os.makedirs("public/earth", exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto("http://127.0.0.1:5173/scripts/gen-earth.html"); pg.wait_for_function("window.ready", timeout=60000)
    for mobile,tag in [(False,"2k"),(True,"1k")]:
        r=pg.evaluate(f"gen({str(mobile).lower()})")
        print(tag, "paint ms", round(r["ms"]))
        for k in ["map","specularMap","emissiveMap","clouds"]:
            d=base64.b64decode(r[k]); open(f"public/earth/{k}-{tag}.webp","wb").write(d); print(" ",k,len(d)//1024,"KB")
    b.close()
