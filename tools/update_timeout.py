# -*- coding: utf-8 -*-
from pathlib import Path
p = Path(r"E:\HintonEdit\engine\api.py")
code = p.read_text(encoding="utf-8")
code = code.replace("ollama._chat(m, system, user_prompt, timeout=30)", "ollama._chat(m, system, user_prompt, timeout=12)")
p.write_text(code, encoding="utf-8")
print("Updated timeout=12 in api.py")
