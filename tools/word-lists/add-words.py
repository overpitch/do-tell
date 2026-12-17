#!/usr/bin/env python3
"""Add words to Do Tell's word lists (~/Library/Application Support/Tell/word-lists.json).

Usage: python3 add-words.py additions.json
Makes a backup first (word-lists.backup-<time>.json in the same folder), never removes
anything, skips words a group already has, and creates a group if it doesn't exist yet.
"""
import json, os, shutil, sys, time

path = os.path.expanduser("~/Library/Application Support/Tell/word-lists.json")
adds = json.load(open(sys.argv[1], encoding="utf-8"))
store = json.load(open(path, encoding="utf-8"))
backup = path.replace(".json", ".backup-" + time.strftime("%Y%m%d-%H%M%S") + ".json")
shutil.copy2(path, backup)

groups = store["groups"]
for name, spec in adds.items():
    g = next((x for x in groups if x["name"].lower() == name.lower()), None)
    if g is None:
        g = {"name": name, "color": spec.get("color", "#cfd8ff"), "words": [], "ly": None, "advanced": []}
        # new groups go before the "Words to avoid" group if there is one
        at = next((i for i, x in enumerate(groups) if x["name"] == "Words to avoid"), len(groups))
        groups.insert(at, g)
        print(f'New group "{name}"')
    have = {w.lower() for w in g["words"]}
    new = [w for w in spec["words"] if w.lower() not in have]
    g["words"].extend(new)
    print(f'{name}: added {len(new)}')

tmp = path + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    f.write(json.dumps(store, indent=2, ensure_ascii=False) + "\n")
os.replace(tmp, path)
print("Backup:", backup)
