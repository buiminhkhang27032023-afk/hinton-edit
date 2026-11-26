# -*- coding: utf-8 -*-
"""Sửa việc khởi tạo thư mục project mới trong project_from_script và project_from_idea."""
from pathlib import Path

p = Path(r"E:\HintonEdit\engine\api.py")
code = p.read_text(encoding="utf-8")

# Thay d = pdir(pid) bằng d = PROJECTS_DIR / pid
code = code.replace(
    'pid = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]\n    d = pdir(pid)',
    'pid = jobs.new_project_id()\n    d = PROJECTS_DIR / pid'
)
code = code.replace(
    'pid = datetime.datetime.now().strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]\r\n    d = pdir(pid)',
    'pid = jobs.new_project_id()\r\n    d = PROJECTS_DIR / pid'
)

p.write_text(code, encoding="utf-8")
print("Fixed project directory creation in api.py!")
