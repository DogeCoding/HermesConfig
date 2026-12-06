#!/usr/bin/env python3
"""Load/save Chiron learn curricula + progress for KB Runtime."""
from __future__ import annotations

import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

TZ = timezone(timedelta(hours=8))


def _now() -> str:
    return datetime.now(TZ).replace(microsecond=0).isoformat()


def curricula_dir(chiron: Path) -> Path:
    return chiron / "taxonomy" / "curricula"


def learn_dir(chiron: Path) -> Path:
    return chiron / "private" / "learn"


def parse_curriculum_yaml(text: str) -> dict[str, Any]:
    """Parse curricula YAML produced by generate_curricula.py (subset)."""
    doc: dict[str, Any] = {"days": []}
    day: dict[str, Any] | None = None
    todo: dict[str, Any] | None = None
    mode = None  # days | todos

    for raw in text.splitlines():
        if not raw.strip() or raw.strip().startswith("#"):
            continue
        indent = len(raw) - len(raw.lstrip(" "))
        s = raw.strip()
        if indent == 0 and ":" in s and not s.startswith("-"):
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if k == "days":
                mode = "days"
                continue
            if k == "equal_track":
                doc[k] = v.lower() in ("true", "yes", "1")
            elif k == "weeks":
                doc[k] = int(v) if v.isdigit() else v
            else:
                doc[k] = v
            mode = None
            day = None
            todo = None
            continue
        if mode == "days" and indent == 2 and s.startswith("- "):
            # - date: ...
            rest = s[2:]
            day = {}
            todo = None
            doc["days"].append(day)
            if ":" in rest:
                k, v = rest.split(":", 1)
                day[k.strip()] = v.strip().strip('"').strip("'")
            continue
        if day is not None and indent == 4 and ":" in s and not s.startswith("-"):
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if k == "todos":
                day["todos"] = []
                todo = None
                continue
            if k == "intensity":
                day[k] = int(v) if v.isdigit() else v
            else:
                day[k] = v
            continue
        if day is not None and indent == 6 and s.startswith("- "):
            rest = s[2:]
            todo = {}
            day.setdefault("todos", []).append(todo)
            if ":" in rest:
                k, v = rest.split(":", 1)
                todo[k.strip()] = v.strip().strip('"').strip("'")
            continue
        if todo is not None and indent >= 8 and ":" in s:
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if k == "estimate_min":
                todo[k] = int(v) if v.isdigit() else v
            else:
                todo[k] = v
    return doc


def load_active(chiron: Path) -> dict:
    p = learn_dir(chiron) / "active.json"
    if not p.is_file():
        return {"curricula": [], "updated": None}
    return json.loads(p.read_text(encoding="utf-8"))


def load_progress(chiron: Path, cid: str) -> dict:
    p = learn_dir(chiron) / "progress" / f"{cid}.json"
    if not p.is_file():
        return {"curriculum_id": cid, "todos": {}, "skipped": {}, "updated": None}
    return json.loads(p.read_text(encoding="utf-8"))


def save_progress(chiron: Path, cid: str, data: dict) -> dict:
    d = learn_dir(chiron) / "progress"
    d.mkdir(parents=True, exist_ok=True)
    data["curriculum_id"] = cid
    data["updated"] = _now()
    path = d / f"{cid}.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


def load_all_curricula(chiron: Path) -> list[dict]:
    out = []
    for p in sorted(curricula_dir(chiron).glob("*.yaml")):
        doc = parse_curriculum_yaml(p.read_text(encoding="utf-8"))
        if doc.get("id"):
            out.append(doc)
    return out


def load_curriculum(chiron: Path, cid: str) -> dict | None:
    p = curricula_dir(chiron) / f"{cid}.yaml"
    if not p.is_file():
        return None
    return parse_curriculum_yaml(p.read_text(encoding="utf-8"))


_NODE_CACHE: dict[str, dict] | None = None


def _excerpt_from_md(path: Path) -> str:
    if not path.is_file():
        return ""
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return ""
    # Prefer「一句话」section
    m = re.search(r"##\s*0\.\s*一句话\s*\n+(.+?)(?:\n##|\Z)", text, re.S)
    if m:
        line = m.group(1).strip().splitlines()[0].strip()
        return line[:180]
    for raw in text.splitlines():
        s = raw.strip()
        if not s or s.startswith("#") or s.startswith(">") or s.startswith("|"):
            continue
        return s[:180]
    return ""


def _guess_content_path(chiron: Path, nid: str) -> Path | None:
    """Best-effort content path from node id (flutter.* / agent.*)."""
    if nid.startswith("flutter."):
        rest = nid[len("flutter.") :]
        base = chiron / "content" / "client-flutter"
        if rest == "root":
            return base / "README.md"
        parts = rest.split(".")
        cand = [
            base.joinpath(*parts[:-1], f"{parts[-1]}.md") if len(parts) > 1 else None,
            base.joinpath(*parts, "README.md"),
            base.joinpath(*parts[:-1], "README.md") if len(parts) > 1 else None,
        ]
        for p in cand:
            if p and p.is_file():
                return p
    if nid.startswith("agent."):
        rest = nid[len("agent.") :]
        base = chiron / "content" / "agent"
        if rest == "root":
            return base / "README.md"
        parts = rest.split(".")
        cand = [
            base.joinpath(*parts[:-1], f"{parts[-1]}.md") if len(parts) > 1 else None,
            base.joinpath(*parts, "README.md"),
        ]
        for p in cand:
            if p and p.is_file():
                return p
    return None


def _node_index(chiron: Path) -> dict[str, dict]:
    """Map node_id -> {title, blurb, graph_id} from graphs.json + content excerpt."""
    global _NODE_CACHE
    if _NODE_CACHE is not None:
        return _NODE_CACHE
    out: dict[str, dict] = {}
    path = chiron / "index" / "graphs.json"
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            data = {}
        for gid, g in (data.get("graphs") or {}).items():
            for nid, n in (g.get("nodes") or {}).items():
                blurb = n.get("blurb") or ""
                if not blurb:
                    cp = _guess_content_path(chiron, nid)
                    if cp:
                        blurb = _excerpt_from_md(cp)
                out[nid] = {
                    "title": n.get("title") or nid,
                    "blurb": blurb,
                    "graph_id": gid,
                }
    _NODE_CACHE = out
    return out


def enrich_day(day: dict, progress: dict, chiron: Path | None = None) -> dict:
    todos_state = progress.get("todos") or {}
    nodes = _node_index(chiron) if chiron else {}
    enriched = []
    for t in day.get("todos") or []:
        st = todos_state.get(t["id"]) or {}
        item = {**t, "done": bool(st.get("done")), "done_at": st.get("at")}
        nid = t.get("node_id")
        if nid and nid in nodes:
            item["node_title"] = nodes[nid].get("title")
            item["node_blurb"] = nodes[nid].get("blurb")
            item.setdefault("graph_id", nodes[nid].get("graph_id"))
        enriched.append(item)
    return {**day, "todos": enriched}


def day_for(chiron: Path, cid: str, day: date) -> dict | None:
    cur = load_curriculum(chiron, cid)
    if not cur:
        return None
    ds = day.isoformat()
    prog = load_progress(chiron, cid)
    for d in cur.get("days") or []:
        if d.get("date") == ds:
            return enrich_day(d, prog, chiron)
    return None


def week_bundle(chiron: Path, anchor: date | None = None) -> dict:
    """Equal-track week view: Mon–Sun for all active curricula."""
    if anchor is None:
        anchor = date.today()
    monday = anchor - timedelta(days=anchor.weekday())
    active = load_active(chiron)
    ids = list(active.get("curricula") or [])
    curricula_meta = []
    days_out = []
    for i in range(7):
        d = monday + timedelta(days=i)
        tracks = []
        for cid in ids:
            day = day_for(chiron, cid, d)
            if day:
                tracks.append(day)
            else:
                tracks.append(
                    {
                        "date": d.isoformat(),
                        "curriculum_id": cid,
                        "intensity": 0,
                        "todos": [],
                        "missing": True,
                    }
                )
        days_out.append({"date": d.isoformat(), "weekday": d.strftime("%a").lower(), "tracks": tracks})
    for cid in ids:
        c = load_curriculum(chiron, cid) or {}
        curricula_meta.append(
            {
                "id": cid,
                "title": c.get("title") or cid,
                "goal": c.get("goal"),
                "weeks": c.get("weeks"),
                "graph_id": c.get("graph_id"),
                "practice_root": c.get("practice_root"),
            }
        )
    return {
        "monday": monday.isoformat(),
        "sunday": (monday + timedelta(days=6)).isoformat(),
        "today": date.today().isoformat(),
        "active": ids,
        "curricula": curricula_meta,
        "days": days_out,
    }


def set_todo_done(chiron: Path, cid: str, todo_id: str, done: bool) -> dict:
    prog = load_progress(chiron, cid)
    todos = prog.setdefault("todos", {})
    if done:
        todos[todo_id] = {"done": True, "at": _now()}
    else:
        todos.pop(todo_id, None)
    return save_progress(chiron, cid, prog)


def stats_range(chiron: Path, start: date, end: date) -> dict:
    active = load_active(chiron)
    by_cur: dict[str, Any] = {}
    for cid in active.get("curricula") or []:
        cur = load_curriculum(chiron, cid)
        prog = load_progress(chiron, cid)
        done_map = prog.get("todos") or {}
        total = done_n = 0
        by_kind: dict[str, dict[str, int]] = {}
        overdue = 0
        today = date.today()
        for day in cur.get("days") or []:
            ds = day.get("date") or ""
            try:
                dd = date.fromisoformat(ds)
            except ValueError:
                continue
            if dd < start or dd > end:
                continue
            for t in day.get("todos") or []:
                total += 1
                k = t.get("kind") or "other"
                by_kind.setdefault(k, {"total": 0, "done": 0})
                by_kind[k]["total"] += 1
                st = done_map.get(t["id"]) or {}
                if st.get("done"):
                    done_n += 1
                    by_kind[k]["done"] += 1
                elif dd < today:
                    overdue += 1
        by_cur[cid] = {
            "title": (cur or {}).get("title") or cid,
            "total": total,
            "done": done_n,
            "rate": round(done_n / total, 3) if total else 0,
            "overdue": overdue,
            "by_kind": by_kind,
        }
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "curricula": by_cur,
        "generated_at": _now(),
    }


def week_stats(chiron: Path, anchor: date | None = None) -> dict:
    if anchor is None:
        anchor = date.today()
    monday = anchor - timedelta(days=anchor.weekday())
    return stats_range(chiron, monday, monday + timedelta(days=6))


def month_stats(chiron: Path, year: int | None = None, month: int | None = None) -> dict:
    today = date.today()
    y = year or today.year
    m = month or today.month
    start = date(y, m, 1)
    if m == 12:
        end = date(y + 1, 1, 1) - timedelta(days=1)
    else:
        end = date(y, m + 1, 1) - timedelta(days=1)
    return stats_range(chiron, start, end)


def write_review_draft(chiron: Path, period: str, stats: dict) -> dict:
    """Write a draft markdown under private/learn/reviews/ (human promote to unit later)."""
    reviews = learn_dir(chiron) / "reviews"
    reviews.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(TZ).strftime("%Y%m%d-%H%M")
    path = reviews / f"{period}-{stamp}.md"
    lines = [
        f"# 学习复盘草稿 · {period}",
        "",
        f"> 生成于 {stats.get('generated_at')} · **草稿**，确认后再 `new-unit` 入库。",
        "",
        f"区间：{stats.get('start')} → {stats.get('end')}",
        "",
    ]
    for cid, s in (stats.get("curricula") or {}).items():
        lines.append(f"## {s.get('title') or cid}")
        lines.append("")
        lines.append(f"- 完成 {s.get('done')}/{s.get('total')}（{int((s.get('rate') or 0)*100)}%）")
        lines.append(f"- 逾期未完成 Todo：{s.get('overdue')}")
        lines.append("- 分类型：")
        for k, v in (s.get("by_kind") or {}).items():
            lines.append(f"  - {k}: {v.get('done')}/{v.get('total')}")
        lines.append("")
    lines.extend(
        [
            "## 自评（手写）",
            "",
            "- 本周最大收获：",
            "- 知识库要加厚的节点：",
            "- 下期调整：",
            "",
        ]
    )
    path.write_text("\n".join(lines), encoding="utf-8")
    return {"path": str(path.relative_to(chiron)), "period": period}
