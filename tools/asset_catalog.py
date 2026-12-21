import os
import json
import csv
from collections import Counter
from PIL import Image

PROJECT = r"D:\DRAGON-ONE"
ROOT = os.path.join(
    PROJECT, "assets", "legacy-study",
    "DragonOne-Lab", "assets"
)
REPORTS = os.path.join(PROJECT, "reports")

os.makedirs(REPORTS, exist_ok=True)

items = []
formats = Counter()
errors = 0

for current, dirs, files in os.walk(ROOT):
    for filename in files:
        path = os.path.join(current, filename)
        ext = os.path.splitext(filename)[1].lower()

        try:
            item = {
                "name": filename,
                "path": path,
                "extension": ext,
                "size_bytes": os.path.getsize(path),
                "width": None,
                "height": None,
                "category": os.path.relpath(current, ROOT)
            }

            if ext in (".jpg", ".jpeg", ".png"):
                try:
                    with Image.open(path) as img:
                        item["width"], item["height"] = img.size
                        item["format"] = img.format
                except Exception as e:
                    item["image_error"] = str(e)

            items.append(item)
            formats[ext or "sem_extensao"] += 1

        except Exception as e:
            errors += 1
            print("Erro:", path, e)

json_path = os.path.join(REPORTS, "asset_catalog.json")
csv_path = os.path.join(REPORTS, "asset_catalog.csv")

with open(json_path, "w", encoding="utf-8") as f:
    json.dump(items, f, ensure_ascii=False, indent=2)

with open(csv_path, "w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=[
        "name", "path", "extension", "size_bytes",
        "width", "height", "format", "category", "image_error"
    ])
    writer.writeheader()
    writer.writerows(items)

print("\n=== DRAGON ONE ASSET LAB ===")
print("Arquivos catalogados:", len(items))
print("Erros:", errors)

for ext, count in formats.most_common():
    print(f"{ext}: {count}")

print("\nRelatorios:")
print(json_path)
print(csv_path)
