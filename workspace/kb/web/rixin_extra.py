#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""日新扩展：娱乐沉淀双挂 · 牌局账 · 媒体旁路（OC-24 余量）。

注意：LaunchAgent 使用系统 python3（无 PyYAML），本模块禁止 import yaml。
"""
from __future__ import annotations

import json
import re
import secrets
import shutil
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import rixin_store

TZ = timezone(timedelta(hours=8))
LIFE_LEISURE = "life.mind.leisure"
FILM_FALLBACK = "film-catalog.root"
GAME_FALLBACK = "game-catalog.root"
MEDIA_ROOT = Path.home() / "Data" / "Chiron-media"


def _now() -> str:
    return datetime.now(TZ).replace(microsecond=0).isoformat()


def _uid() -> str:
    return "chr_" + secrets.token_hex(5)


def _yaml_quote(s: str) -> str:
    s = str(s).replace("\\", "\\\\").replace('"', '\\"')
    return f'"{s}"'


# ---------------------------------------------------------------- 图谱挂载（文本级，避免 PyYAML）


def _graph_path(chiron: Path, gid: str) -> Path:
    return chiron / "taxonomy" / "graphs" / f"{gid}.yaml"


def _match_catalog_node(chiron: Path, catalog: str, title: str) -> str:
    title = (title or "").strip()
    fallback = FILM_FALLBACK if catalog == "film-catalog" else GAME_FALLBACK
    if not title:
        return fallback
    p = _graph_path(chiron, catalog)
    if not p.is_file():
        return fallback
    text = p.read_text(encoding="utf-8")
    # 找 title: "..." 且同节点块的 id
    for m in re.finditer(
        r"- id: ([^\n]+)\n(?:.*\n)*?  title: [\"']?([^\n\"']+)",
        text,
    ):
        nid, nt = m.group(1).strip(), m.group(2).strip()
        if title in nt or nt in title:
            return nid
    return fallback


def _add_mount(chiron: Path, gid: str, node_id: str, unit_id: str, role: str) -> bool:
    """在指定节点 mounts 列表追加；若已存在同 unit 则跳过。返回是否新加。"""
    p = _graph_path(chiron, gid)
    text = p.read_text(encoding="utf-8")
    block = _extract_node_block(text, node_id)
    if block is None:
        raise KeyError(f"node {node_id} not in {gid}")
    if f"unit_id: {unit_id}" in block:
        return False

    start = text.index(block)
    end = start + len(block)

    empty = re.search(r"^([ \t]*)mounts:\s*\[\s*\]\s*$", block, re.M)
    listed = re.search(r"^([ \t]*)mounts:\s*$", block, re.M)
    if empty:
        indent = empty.group(1)
        mount_block = (
            f"{indent}mounts:\n"
            f"{indent}  - unit_id: {unit_id}\n"
            f"{indent}    role: {role}\n"
        )
        new_block = block[: empty.start()] + mount_block + block[empty.end() :].lstrip("\n")
        if not new_block.endswith("\n"):
            new_block += "\n"
    elif listed:
        indent = listed.group(1)
        insert = f"{indent}  - unit_id: {unit_id}\n{indent}    role: {role}\n"
        # 插在 mounts: 行之后
        line_end = listed.end()
        # 跳过 mounts: 后的换行
        if line_end < len(block) and block[line_end] == "\n":
            line_end += 1
        new_block = block[:line_end] + insert + block[line_end:]
    else:
        # 推断缩进：取 status/blurb 行
        ind_m = re.search(r"^([ \t]+)(status|blurb|children):", block, re.M)
        indent = ind_m.group(1) if ind_m else "  "
        mount_block = (
            f"{indent}mounts:\n"
            f"{indent}  - unit_id: {unit_id}\n"
            f"{indent}    role: {role}\n"
        )
        new_block = block.rstrip() + "\n" + mount_block

    new_block = re.sub(r"(status: )empty", r"\1partial", new_block, count=1)
    text = text[:start] + new_block + text[end:]
    p.write_text(text, encoding="utf-8")
    return True

def _extract_node_block(text: str, node_id: str) -> str | None:
    marker = f"- id: {node_id}\n"
    if marker not in text:
        return None
    start = text.index(marker)
    rest = text[start:]
    nxt = re.search(r"\n- id: ", rest[1:])
    end = start + 1 + nxt.start() if nxt else len(text)
    return text[start:end]


def _create_private_note(chiron: Path, title: str, body: str, topics: list[str]) -> str:
    uid = _uid()
    unit_dir = chiron / "units" / uid
    priv = chiron / "private" / uid
    unit_dir.mkdir(parents=True)
    priv.mkdir(parents=True)
    ts = _now()
    topics_yaml = "\n".join(f"    - {t}" for t in topics) if topics else "    []"
    if not topics:
        topics_yaml = " []"
        meta = f"""id: {uid}
title: {_yaml_quote(title)}
status: active
sensitivity: private
facets:
  projects:
    - personal
  stacks: []
  topics: []
  kinds:
    - note
timestamps:
  created: {ts}
  updated: {ts}
body:
  path: ../../private/{uid}/unit.md
links:
  source:
    system: rixin
    ref: leisure-deposit
"""
    else:
        meta = f"""id: {uid}
title: {_yaml_quote(title)}
status: active
sensitivity: private
facets:
  projects:
    - personal
  stacks: []
  topics:
{topics_yaml}
  kinds:
    - note
timestamps:
  created: {ts}
  updated: {ts}
body:
  path: ../../private/{uid}/unit.md
links:
  source:
    system: rixin
    ref: leisure-deposit
"""
    (unit_dir / "meta.yaml").write_text(meta, encoding="utf-8")
    (priv / "unit.md").write_text(body.strip() + "\n", encoding="utf-8")
    (unit_dir / "history.jsonl").write_text(
        json.dumps({"at": ts, "summary": "rixin leisure deposit"}, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return uid


def collect_week_leisure(chiron: Path, anchor: date | None = None) -> list[dict]:
    if anchor is None:
        anchor = date.today()
    monday = anchor - timedelta(days=anchor.weekday())
    items: list[dict] = []
    for i in range(7):
        ds = (monday + timedelta(days=i)).isoformat()
        lg = rixin_store.load_log(chiron, ds)
        lv = lg.get("leisure") or {}
        m = lg.get("metrics") or {}
        if lv.get("drama_title") or lv.get("drama_note"):
            items.append({
                "date": ds,
                "kind": "drama",
                "title": (lv.get("drama_title") or "").strip() or "未命名剧",
                "note": (lv.get("drama_note") or "").strip(),
                "minutes": m.get("drama_min"),
            })
        if lv.get("game_title") or m.get("game_min"):
            items.append({
                "date": ds,
                "kind": "game",
                "title": (lv.get("game_title") or "").strip() or "未命名游戏",
                "note": "",
                "minutes": m.get("game_min"),
            })
    return items


def deposit_leisure_week(chiron: Path, anchor: date | None = None, dry_run: bool = False) -> dict:
    items = collect_week_leisure(chiron, anchor)
    if not items:
        return {"ok": True, "created": [], "skipped": [], "message": "本周无剧/游戏记录"}

    merged: dict[tuple[str, str], dict] = {}
    for it in items:
        key = (it["kind"], it["title"])
        cur = merged.get(key)
        if not cur:
            merged[key] = {**it, "dates": [it["date"]]}
        else:
            cur["dates"].append(it["date"])
            if it.get("note") and not cur.get("note"):
                cur["note"] = it["note"]
            if it.get("minutes"):
                cur["minutes"] = int(cur.get("minutes") or 0) + int(it["minutes"] or 0)

    created = []
    skipped = []
    for (kind, title), it in merged.items():
        utitle = f"我的{'观剧' if kind == 'drama' else '游戏'} · {title}"
        existing = _find_unit_by_title(chiron, utitle)
        if existing:
            skipped.append({"title": title, "unit_id": existing, "reason": "already"})
            continue
        if dry_run:
            created.append({"title": title, "kind": kind, "dry_run": True})
            continue
        catalog = "film-catalog" if kind == "drama" else "game-catalog"
        node = _match_catalog_node(chiron, catalog, title)
        dates = "、".join(it.get("dates") or [it["date"]])
        body = "\n".join([
            f"# {utitle}",
            "",
            f"> 来源：日新 · {dates}",
            "",
            "## 点评",
            "",
            it.get("note") or "（当日未写长评，仅有记录）",
            "",
            "## 时长",
            "",
            f"- 约 {it.get('minutes') or '—'} 分钟",
            "",
            "## 挂载",
            "",
            f"- life：`{LIFE_LEISURE}`（canonical）",
            f"- {catalog}：`{node}`（satellite）",
            "",
        ])
        topics = ["rixin-leisure", "film" if kind == "drama" else "game"]
        uid = _create_private_note(chiron, utitle, body, topics)
        _add_mount(chiron, "life", LIFE_LEISURE, uid, "canonical")
        _add_mount(chiron, catalog, node, uid, "satellite")
        created.append({"title": title, "kind": kind, "unit_id": uid, "catalog_node": node})

    rebuild = chiron / "scripts" / "rebuild-indexes.sh"
    if created and rebuild.is_file() and not dry_run:
        try:
            subprocess.run([str(rebuild)], check=False, capture_output=True, timeout=120)
        except (OSError, subprocess.TimeoutExpired):
            pass

    return {
        "ok": True,
        "created": created,
        "skipped": skipped,
        "count": len(created),
        "message": f"新建 {len(created)} 条，跳过 {len(skipped)} 条",
    }


def _find_unit_by_title(chiron: Path, title: str) -> str | None:
    units = chiron / "units"
    if not units.is_dir():
        return None
    needle = f'title: "{title}"'
    needle2 = f"title: {title!r}"
    for meta_p in units.glob("*/meta.yaml"):
        try:
            text = meta_p.read_text(encoding="utf-8")
        except OSError:
            continue
        if needle in text or f"title: '{title}'" in text or title in text.split("\n")[1:4]:
            # 更严：首个 title 行
            for line in text.splitlines():
                if line.startswith("title:"):
                    val = line.split(":", 1)[1].strip().strip("\"'")
                    if val == title:
                        return meta_p.parent.name
                    break
    return None


# ---------------------------------------------------------------- 牌局账


def play_dir(chiron: Path) -> Path:
    d = rixin_store.rixin_dir(chiron) / "play"
    d.mkdir(parents=True, exist_ok=True)
    return d


def play_sessions_path(chiron: Path) -> Path:
    return play_dir(chiron) / "sessions.jsonl"


def list_play_sessions(chiron: Path, start: str | None = None, end: str | None = None) -> list[dict]:
    p = play_sessions_path(chiron)
    if not p.is_file():
        return []
    out = []
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        ds = row.get("date") or ""
        if start and ds < start:
            continue
        if end and ds > end:
            continue
        out.append(row)
    out.sort(key=lambda r: (r.get("date") or "", r.get("at") or ""))
    return out


def add_play_session(chiron: Path, payload: dict) -> dict:
    ds = (payload.get("date") or date.today().isoformat()).strip()
    try:
        net = int(payload.get("net"))
    except (TypeError, ValueError):
        raise ValueError("net 须为整数（盈为正、亏为负）")
    row = {
        "id": "pl_" + secrets.token_hex(4),
        "date": ds,
        "at": _now(),
        "game": str(payload.get("game") or "麻将")[:40],
        "net": net,
        "people": str(payload.get("people") or "")[:80],
        "note": str(payload.get("note") or "")[:200],
    }
    if payload.get("mood") is not None:
        try:
            row["mood"] = int(payload.get("mood"))
        except (TypeError, ValueError):
            pass
    path = play_sessions_path(chiron)
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")
    return row


def play_stats(chiron: Path, anchor: date | None = None) -> dict:
    if anchor is None:
        anchor = date.today()
    monday = anchor - timedelta(days=anchor.weekday())
    sunday = monday + timedelta(days=6)
    month_start = anchor.replace(day=1)
    if anchor.month == 12:
        month_end = anchor.replace(year=anchor.year + 1, month=1, day=1) - timedelta(days=1)
    else:
        month_end = anchor.replace(month=anchor.month + 1, day=1) - timedelta(days=1)

    def agg(rows: list[dict]) -> dict:
        nets = [int(r.get("net") or 0) for r in rows]
        return {
            "count": len(rows),
            "net": sum(nets),
            "win": sum(1 for n in nets if n > 0),
            "lose": sum(1 for n in nets if n < 0),
            "flat": sum(1 for n in nets if n == 0),
        }

    all_rows = list_play_sessions(chiron)
    week = [r for r in all_rows if monday.isoformat() <= (r.get("date") or "") <= sunday.isoformat()]
    month = [
        r
        for r in all_rows
        if month_start.isoformat() <= (r.get("date") or "") <= month_end.isoformat()
    ]
    return {
        "week": {"start": monday.isoformat(), "end": sunday.isoformat(), **agg(week), "sessions": week},
        "month": {"start": month_start.isoformat(), "end": month_end.isoformat(), **agg(month)},
        "all": agg(all_rows),
    }


# ---------------------------------------------------------------- 媒体旁路


def media_root() -> Path:
    MEDIA_ROOT.mkdir(parents=True, exist_ok=True)
    return MEDIA_ROOT


def thumbs_dir(chiron: Path) -> Path:
    d = rixin_store.rixin_dir(chiron) / "thumbs"
    d.mkdir(parents=True, exist_ok=True)
    return d


def save_day_media(
    chiron: Path,
    ds: str,
    raw: bytes,
    filename: str,
    caption: str = "",
    mime: str = "",
) -> dict:
    if len(raw) > 25 * 1024 * 1024:
        raise ValueError("文件过大（上限 25MB）")
    ext = Path(filename or "img.jpg").suffix.lower() or ".jpg"
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".mp4", ".mov"}:
        raise ValueError("不支持的文件类型")
    mid = "m_" + secrets.token_hex(5)
    day_dir = media_root() / ds[:4] / ds[5:7] / ds[8:10]
    day_dir.mkdir(parents=True, exist_ok=True)
    src_name = f"{mid}{ext}"
    src_path = day_dir / src_name
    src_path.write_bytes(raw)

    kind = "video" if ext in {".mp4", ".mov"} else "image"
    thumb_name = f"{mid}.jpg"
    thumb_path = thumbs_dir(chiron) / thumb_name
    _make_thumb(src_path, thumb_path, kind)

    entry = {
        "id": mid,
        "kind": kind,
        "caption": str(caption or "")[:200],
        "mime": mime or "",
        "src": str(src_path.relative_to(media_root())),
        "thumb": thumb_name if thumb_path.is_file() and thumb_path.stat().st_size > 0 else "",
        "at": _now(),
    }
    log = rixin_store.load_log(chiron, ds)
    media = list(log.get("media") or [])
    media.append(entry)
    log["media"] = media
    rixin_store.save_log(chiron, ds, log)
    return entry


def _make_thumb(src: Path, dest: Path, kind: str) -> None:
    if kind == "video":
        dest.write_bytes(b"")
        return
    try:
        subprocess.run(
            ["sips", "-Z", "720", str(src), "--out", str(dest)],
            check=True,
            capture_output=True,
            timeout=60,
        )
        if not dest.is_file() or dest.stat().st_size == 0:
            shutil.copy2(src, dest)
    except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
        try:
            shutil.copy2(src, dest)
        except OSError:
            dest.write_bytes(b"")


def list_day_media(chiron: Path, ds: str) -> list[dict]:
    return list(rixin_store.load_log(chiron, ds).get("media") or [])
