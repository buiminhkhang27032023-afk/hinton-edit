"""Kết nối AI KHÔNG CẦN KEY (MCP): ghi cấu hình để Claude Desktop / Gemini CLI / Antigravity / Codex / Copilot
nhìn thấy công cụ 'hinton-edit' (mcp_server/server.py). AI dùng tài khoản người dùng đang đăng nhập -> 0đ API.
Thắng đã đồng ý (22/10/2026). Chỉ chạy khi người dùng bấm nút "Nối" trong Cài đặt; chỉ thêm mục 'hinton-edit',
không đụng cài đặt khác; luôn sao lưu file cũ thành .bak trước khi ghi."""
from __future__ import annotations

import json
import os
import re
import shutil
import sys
from pathlib import Path

from .config import ROOT

NAME = "hinton-edit"
HOME = Path.home()
APPDATA = Path(os.environ.get("APPDATA", HOME / "AppData/Roaming"))
LOCAL = Path(os.environ.get("LOCALAPPDATA", HOME / "AppData/Local"))

CLIENTS = {
    "claude": ("Claude Desktop", "Dùng tài khoản Claude đang đăng nhập"),
    "gemini": ("Gemini CLI", "Đăng nhập Gmail — miễn phí"),
    "antigravity": ("Antigravity", "IDE của Google — đăng nhập Gmail"),
    "codex": ("Codex (ChatGPT)", "Đăng nhập tài khoản ChatGPT"),
    "copilot": ("GitHub Copilot", "VS Code / Copilot CLI"),
}


def _py() -> str:
    exe = Path(sys.executable)
    if exe.name.lower() == "pythonw.exe":
        exe = exe.with_name("python.exe")
    return str(exe)


def _srv() -> str:
    return str(ROOT / "mcp_server" / "server.py")


def _targets(client: str) -> list[tuple[Path, str]]:
    """(file cấu hình, kiểu): mcp (mcpServers), vscode (servers), copilot_cli, codex (toml)."""
    if client == "claude":
        ds = [APPDATA / "Claude"]
        if (LOCAL / "Packages").is_dir():
            ds += [p / "LocalCache/Roaming/Claude" for p in (LOCAL / "Packages").glob("Claude_*")]
        return [(d / "claude_desktop_config.json", "mcp") for d in ds if d.is_dir()]
    if client == "gemini":
        return [(HOME / ".gemini/settings.json", "mcp")] if (HOME / ".gemini").is_dir() else []
    if client == "antigravity":
        out = []
        if (HOME / ".gemini/antigravity").is_dir() or (LOCAL / "Programs/Antigravity").is_dir():
            out.append((HOME / ".gemini/antigravity/mcp_config.json", "mcp"))
        if (HOME / ".gemini/config").is_dir():
            out.append((HOME / ".gemini/config/mcp_config.json", "mcp"))
        return out
    if client == "codex":
        return [(HOME / ".codex/config.toml", "codex")] if (HOME / ".codex").is_dir() else []
    if client == "copilot":
        out = []
        if (APPDATA / "Code/User").is_dir():
            out.append((APPDATA / "Code/User/mcp.json", "vscode"))
        if (HOME / ".copilot").is_dir():
            out.append((HOME / ".copilot/mcp-config.json", "copilot_cli"))
        return out
    return []


def _linked(path: Path, kind: str) -> bool:
    if not path.is_file():
        return False
    t = path.read_text(encoding="utf-8", errors="ignore")
    return ("mcp_servers.hinton_edit" in t) if kind == "codex" else (f'"{NAME}"' in t)


def status() -> list[dict]:
    out = []
    for k, (label, note) in CLIENTS.items():
        ts = _targets(k)
        out.append({"id": k, "label": label, "note": note, "installed": bool(ts),
                    "linked": bool(ts) and all(_linked(p, kind) for p, kind in ts)})
    return out


def _load_json(p: Path) -> dict:
    if not p.is_file():
        return {}
    raw = p.read_text(encoding="utf-8", errors="ignore")
    if not raw.strip():
        return {}
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        clean = re.sub(r"(?m)^\s*//.*$", "", raw)            # JSONC: bỏ chú thích //
        clean = re.sub(r",(\s*[}\]])", r"\1", clean)          # bỏ dấu phẩy thừa
        return json.loads(clean)


def link(client: str) -> dict:
    ts = _targets(client)
    if not ts:
        return {"ok": False, "error": f"Chưa thấy {CLIENTS[client][0]} trên máy — cài và mở nó 1 lần rồi bấm lại."}
    cmd, args = _py(), [_srv()]
    env = {"PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    done = []
    for p, kind in ts:
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.is_file():
            shutil.copy2(p, p.with_name(p.name + ".bak"))
        if kind == "codex":
            t = p.read_text(encoding="utf-8", errors="ignore") if p.is_file() else ""
            t = re.sub(r"(?ms)^\[mcp_servers\.hinton_edit(?:\.env)?\]\s*\n.*?(?=^\[|\Z)", "", t).rstrip()
            t += (f"\n\n[mcp_servers.hinton_edit]\ncommand = '{cmd}'\nargs = ['{args[0]}']\nstartup_timeout_sec = 60\n"
                  f"\n[mcp_servers.hinton_edit.env]\nPYTHONUTF8 = '1'\nPYTHONIOENCODING = 'utf-8'\n")
            p.write_text(t.lstrip(), encoding="utf-8")
        else:
            j = _load_json(p)
            if kind == "vscode":
                j.setdefault("servers", {})[NAME] = {"type": "stdio", "command": cmd, "args": args, "env": env}
            elif kind == "copilot_cli":
                j.setdefault("mcpServers", {})[NAME] = {"type": "local", "command": cmd, "args": args, "env": env, "tools": ["*"]}
            else:
                j.setdefault("mcpServers", {})[NAME] = {"command": cmd, "args": args, "env": env}
            p.write_text(json.dumps(j, ensure_ascii=False, indent=2), encoding="utf-8")
        done.append(str(p))
    return {"ok": True, "files": done,
            "next": f"Tắt hẳn {CLIENTS[client][0]} rồi mở lại — sẽ thấy công cụ 'hinton-edit'."}
