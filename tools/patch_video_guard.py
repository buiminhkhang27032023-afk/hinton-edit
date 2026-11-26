# -*- coding: utf-8 -*-
from pathlib import Path
p = Path(r"E:\HintonEdit\engine\api.py")
t = p.read_text(encoding="utf-8")
old = '''    it = plan["images"][idx]
    url = it.get("url") or it.get("file")'''
new = '''    it = plan["images"][idx]
    if it.get("video"):
        raise HTTPException(400, "Tính năng tách nền chỉ hỗ trợ ảnh tĩnh, không áp dụng cho video clip.")
    url = it.get("url") or it.get("file")'''
if old in t:
    p.write_text(t.replace(old, new, 1), encoding="utf-8")
    print("Guard added successfully!")
else:
    print("Pattern not found")
