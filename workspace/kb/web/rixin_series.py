#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""动态系列工作台：注册表、本周任务视图、改期、LLM 草案（人审后采纳）。"""
from __future__ import annotations

import json
import os
import re
import subprocess
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

import rixin_manage
import rixin_store

DEFAULT_REGISTRY = [
    {
        "id": "interview",
        "zh": "面试",
        "goal": "WEEX 移动端面试窗：盘口/并发、SwiftUI、性能与 STAR，按日推进到一面/二面。",
        "graph_id": "career-interview",
        "node_id": "career.campaign.202612",
        "graph_zh": "求职 · 本月战役",
        "tracks": ["job"],
        "kind": "review",
    },
    {
        "id": "body",
        "zh": "身体",
        "goal": "睡眠矫正（起床锚点）+ 减脂训练；漏打不追债，从今天继续。",
        "graph_id": "life",
        "node_id": "life.body",
        "graph_zh": "人生 · 身",
        "tracks": ["body"],
        "kind": "habit",
        "fixed": True,
    },
    {
        "id": "income",
        "zh": "进账",
        "goal": "面试窗外的轻量进账：投递/客栈/回消息；不冲垮面试主线。",
        "graph_id": "getmoney",
        "node_id": "getmoney.root",
        "graph_zh": "GetMoney",
        "tracks": ["gig", "job"],
        "kinds": ["apply", "outreach", "code"],
        "kind": "apply",
    },
    {
        "id": "learn",
        "zh": "学习",
        "goal": "面试窗外的只读薄课（Flutter / Agent），对照岗位补洞，不叠大课。",
        "graph_id": "agent",
        "node_id": "agent.career-map",
        "graph_zh": "Agent · 岗位地图",
        "tracks": ["skill"],
        "kind": "read",
    },
]

AGENT = Path(__file__).resolve().parent / "series_agent.mjs"


def _slug(name: str) -> str:
    raw = re.sub(r"[^a-zA-Z0-9\u4e00-\u9fff]+", "-", (name or "").strip()).strip("-").lower()
    if not raw:
        return f"s-{uuid4().hex[:8]}"
    # ascii-ish id for yaml
    ascii_id = re.sub(r"[^a-z0-9]+", "-", raw.encode("ascii", "ignore").decode() or "s")
    ascii_id = ascii_id.strip("-") or f"s-{uuid4().hex[:6]}"
    return ascii_id[:32]


def ensure_registry(data: dict) -> list[dict]:
    reg = data.get("registry")
    if not isinstance(reg, list) or not reg:
        reg = [dict(x) for x in DEFAULT_REGISTRY]
        data["registry"] = reg
    defaults = {str(x.get("id")): x for x in DEFAULT_REGISTRY if x.get("id")}
    # ensure series buckets exist；补全缺省目标/图谱挂钩
    series = data.setdefault("series", {})
    dirty = False
    for item in reg:
        sid = str(item.get("id") or "")
        if not sid:
            continue
        dflt = defaults.get(sid) or {}
        for key in ("goal", "graph_id", "node_id", "graph_zh"):
            if not item.get(key) and dflt.get(key):
                item[key] = dflt[key]
                dirty = True
        series.setdefault(sid, {"zh": item.get("zh") or sid, "goal": item.get("goal") or "", "results": []})
        series[sid].setdefault("zh", item.get("zh") or sid)
        if item.get("goal") and not series[sid].get("goal"):
            series[sid]["goal"] = item.get("goal") or ""
            dirty = True
        series[sid].setdefault("goal", item.get("goal") or "")
        series[sid].setdefault("results", [])
        # 同步图谱字段到 series 桶，便于工作台读取
        for key in ("graph_id", "node_id", "graph_zh"):
            if item.get(key) and series[sid].get(key) != item.get(key):
                series[sid][key] = item[key]
                dirty = True
    data["registry"] = reg
    # 供调用方决定是否 save；勿写入 manage.json
    data.pop("_registry_dirty", None)
    if dirty:
        data["__registry_dirty"] = True
    return reg


def registry_ids(data: dict) -> set[str]:
    return {str(x.get("id")) for x in ensure_registry(data) if x.get("id")}


def add_series(chiron: Path, *, name: str, goal: str = "", week_start: date | None = None) -> dict:
    name = (name or "").strip()
    if not name or len(name) > 40:
        raise ValueError("系列名需要 1–40 字")
    goal = (goal or "").strip()[:400]
    data = rixin_manage.load_manage(chiron, week_start)
    reg = ensure_registry(data)
    sid = _slug(name)
    # avoid collision
    existing = {str(x.get("id")) for x in reg}
    base = sid
    n = 2
    while sid in existing:
        sid = f"{base}-{n}"
        n += 1
    reg.append({"id": sid, "zh": name, "goal": goal, "tracks": ["job"], "kind": "review"})
    data["registry"] = reg
    data.setdefault("series", {})[sid] = {"zh": name, "goal": goal, "results": []}
    data.setdefault("sync", {})["dirty"] = True
    rixin_manage.save_manage(chiron, data)
    return workbench_bundle(chiron, week_start, selected=sid)


def _todo_matches_series(todo: dict, series: dict) -> bool:
    if todo.get("series_id") and todo.get("series_id") == series.get("id"):
        return True
    tracks = set(series.get("tracks") or [])
    kinds = set(series.get("kinds") or [])
    track = str(todo.get("track") or "")
    kind = str(todo.get("kind") or "")
    if series.get("id") == "income":
        # income: apply/outreach/gig; exclude interview-style review job
        if track == "gig":
            return True
        if track == "job" and kind in ("apply", "outreach", "code"):
            return True
        return False
    if series.get("id") == "interview":
        return track == "job" and kind not in ("apply", "outreach", "code")
    if tracks and track in tracks:
        if kinds and kind not in kinds:
            return False
        return True
    return False


PATH_DAYS = 14


def path_plan_todos(chiron: Path, *, start: date | None = None, days: int = PATH_DAYS) -> list[dict]:
    """系列全路径：从 start（默认今天）起 days 天内的计划项。"""
    plan = rixin_store.load_plan(chiron)
    out = []
    today = rixin_store.rixin_today()
    anchor = start or today
    want = {(anchor + timedelta(days=i)).isoformat() for i in range(max(1, days))}
    for day in plan.get("days") or []:
        ds = str(day.get("date") or "")[:10]
        if ds not in want:
            continue
        log = rixin_store.load_log(chiron, ds)
        state = log.get("todos") or {}
        for t in day.get("todos") or []:
            tid = str(t.get("id") or "")
            st = state.get(tid) or {}
            done = bool(st.get("done"))
            deferred = bool(st.get("deferred"))
            try:
                d = date.fromisoformat(ds)
            except ValueError:
                d = today
            drift = (not done) and (not deferred) and d < today
            out.append({
                "id": tid,
                "title": t.get("title") or tid,
                "date": ds,
                "track": t.get("track"),
                "kind": t.get("kind"),
                "estimate_min": t.get("estimate_min"),
                "series_id": t.get("series_id"),
                "notes": (t.get("notes") or "")[:200],
                "done": done,
                "deferred": deferred,
                "drift": drift,
                "habit": False,
                "source": "plan",
            })
    return out


def week_plan_todos(chiron: Path, week_start: date) -> list[dict]:
    """兼容旧调用：等价于该周一起 7 天窗口。"""
    return path_plan_todos(chiron, start=week_start, days=7)


def _habit_key(todo: dict) -> str:
    title = str(todo.get("title") or "")
    kind = str(todo.get("kind") or "")
    if "起床" in title or kind == "habit":
        return "wake"
    if kind == "fitness" or "减脂" in title or "散步" in title or "拉伸" in title:
        return "fitness"
    return f"other:{title[:24]}"


def _collapse_habits(items: list[dict]) -> list[dict]:
    """同节奏习惯折叠成「每天」卡，避免列表复制 N 条。"""
    today = rixin_store.rixin_today().isoformat()
    groups: dict[str, list[dict]] = {}
    for t in items:
        groups.setdefault(_habit_key(t), []).append(t)
    out = []
    for key, members in groups.items():
        members = sorted(members, key=lambda x: (x.get("date") or "", x.get("id") or ""))
        if len(members) <= 1 and key.startswith("other:"):
            out.extend(members)
            continue
        done_n = sum(1 for m in members if m.get("done"))
        next_one = next((m for m in members if (m.get("date") or "") >= today and not m.get("done")), None)
        if not next_one:
            next_one = next((m for m in members if (m.get("date") or "") >= today), members[-1] if members else None)
        sample = next_one or members[0]
        out.append({
            "id": f"habit:{key}",
            "title": sample.get("title"),
            "date": sample.get("date"),
            "track": sample.get("track"),
            "kind": sample.get("kind"),
            "estimate_min": sample.get("estimate_min"),
            "notes": sample.get("notes") or "",
            "done": done_n == len(members) and len(members) > 0,
            "deferred": False,
            "drift": False,
            "habit": True,
            "cadence": "每天",
            "instances": len(members),
            "done_count": done_n,
            "next_date": sample.get("date"),
            "source": "habit",
            "member_ids": [m.get("id") for m in members],
        })
    out.sort(key=lambda x: (0 if x.get("habit") else 1, x.get("date") or "", x.get("id") or ""))
    return out


def series_tasks(chiron: Path, series: dict, week_start: date) -> list[dict]:
    """系列路径任务（今天起 PATH_DAYS；习惯系列折叠）。"""
    today = rixin_store.rixin_today()
    items = [
        t for t in path_plan_todos(chiron, start=today, days=PATH_DAYS)
        if _todo_matches_series(t, series) and not t.get("deferred")
    ]
    sid = str(series.get("id") or "")
    is_habit_series = sid == "body" or series.get("kind") == "habit" or series.get("fixed")
    if is_habit_series:
        items = _collapse_habits(items)
    else:
        items.sort(key=lambda x: (x.get("date") or "", x.get("id") or ""))
    return items


def workbench_fields(
    chiron: Path,
    week_start: date | None = None,
    selected: str | None = None,
) -> tuple[list[dict], dict]:
    """返回 (registry, workbench)。供 manage_bundle 组装，避免循环引用。"""
    data = rixin_manage.load_manage(chiron, week_start)
    ws = rixin_manage.week_monday(week_start)
    reg = ensure_registry(data)
    if data.pop("__registry_dirty", False):
        rixin_manage.save_manage(chiron, data)
    sel = selected or (reg[0]["id"] if reg else None)
    series_meta = next((x for x in reg if x.get("id") == sel), None)
    if series_meta:
        # 合并 series 桶里的 goal/图谱，优先 registry
        bucket = (data.get("series") or {}).get(sel) or {}
        series_meta = dict(series_meta)
        for key in ("goal", "graph_id", "node_id", "graph_zh"):
            if not series_meta.get(key) and bucket.get(key):
                series_meta[key] = bucket[key]
    tasks = series_tasks(chiron, series_meta or {}, ws) if series_meta else []
    path_total = 0
    path_done = 0
    for t in tasks:
        if t.get("habit"):
            path_total += int(t.get("instances") or 1)
            path_done += int(t.get("done_count") or 0)
        else:
            path_total += 1
            if t.get("done"):
                path_done += 1
    drift_n = sum(1 for t in tasks if t.get("drift"))
    today_iso = rixin_store.rixin_today().isoformat()
    today_n = sum(
        1 for t in tasks
        if not t.get("habit") and t.get("date") == today_iso and not t.get("done")
    )
    window_end = (rixin_store.rixin_today() + timedelta(days=PATH_DAYS - 1)).isoformat()
    wb = {
        "selected": sel,
        "series": series_meta,
        "mode": "habit" if (series_meta or {}).get("id") == "body" or (series_meta or {}).get("kind") == "habit" else "path",
        "window_start": today_iso,
        "window_end": window_end,
        "tasks": tasks,
        "done": path_done,
        "total": path_total,
        "drift": drift_n,
        "today_due": today_n,
        "steps": len([t for t in tasks if not t.get("habit")]),
    }
    return reg, wb


def workbench_bundle(
    chiron: Path,
    week_start: date | None = None,
    selected: str | None = None,
) -> dict:
    """完整管理包（含日历/用钱），内部走 manage_bundle。"""
    return rixin_manage.manage_bundle(chiron, week_start, selected=selected)


def update_plan_todo(
    chiron: Path,
    *,
    todo_id: str,
    title: str | None = None,
    new_date: str | None = None,
    week_start: date | None = None,
) -> dict:
    """改标题和/或改期。"""
    if new_date:
        bundle = reschedule_plan_todo(chiron, todo_id=todo_id, new_date=new_date, week_start=week_start)
    else:
        bundle = workbench_bundle(chiron, week_start)
    if title is not None:
        title = title.strip()
        if not title or len(title) > 80:
            raise ValueError("标题需要 1–80 字")
        path = rixin_store.rixin_dir(chiron) / "plan.yaml"
        text = path.read_text(encoding="utf-8")
        # 找到该 id 的 title 行并替换
        m = re.search(rf"(^      - id: {re.escape(todo_id)}\n(?:        .*\n)*?        title: )(\".*?\"|[^\n]+)", text, re.M)
        if not m:
            raise ValueError("计划里找不到该任务标题")
        safe = title.replace('"', "'")
        text2 = text[: m.start(1)] + m.group(1) + f'"{safe}"' + text[m.end(2) :]
        path.write_text(text2, encoding="utf-8")
        data = rixin_manage.load_manage(chiron, week_start)
        data.setdefault("sync", {})["dirty"] = True
        rixin_manage.save_manage(chiron, data)
        bundle = workbench_bundle(chiron, week_start)
    return bundle


def delete_plan_todo(chiron: Path, *, todo_id: str, week_start: date | None = None) -> dict:
    path = rixin_store.rixin_dir(chiron) / "plan.yaml"
    text = path.read_text(encoding="utf-8")
    # 找所在日
    plan = rixin_store.load_plan(chiron)
    ds = None
    for day in plan.get("days") or []:
        for t in day.get("todos") or []:
            if t.get("id") == todo_id:
                ds = str(day.get("date") or "")[:10]
                break
        if ds:
            break
    if not ds:
        raise ValueError("计划里找不到该任务")
    s, e, block = _extract_day_block(text, ds)
    block2, removed = _remove_todo_from_block(block, todo_id)
    if not removed:
        raise ValueError("未能删除该任务")
    path.write_text(text[:s] + block2 + text[e:], encoding="utf-8")
    data = rixin_manage.load_manage(chiron, week_start)
    data.setdefault("sync", {})["dirty"] = True
    rixin_manage.save_manage(chiron, data)
    return workbench_bundle(chiron, week_start)


def _extract_day_block(text: str, ds: str) -> tuple[int, int, str]:
    m = re.search(rf"^  - date: {re.escape(ds)}\n", text, re.M)
    if not m:
        raise ValueError(f"计划里没有 {ds}")
    start = m.start()
    n = re.search(r"^  - date: ", text[m.end():], re.M)
    end = m.end() + n.start() if n else len(text)
    return start, end, text[start:end]


def _remove_todo_from_block(block: str, todo_id: str) -> tuple[str, str | None]:
    lines = block.splitlines()
    out = []
    i = 0
    removed = None
    while i < len(lines):
        line = lines[i]
        if line.startswith("      - id:") and todo_id in line:
            chunk = [line]
            i += 1
            while i < len(lines) and lines[i].startswith("        "):
                chunk.append(lines[i])
                i += 1
            removed = "\n".join(chunk)
            continue
        out.append(line)
        i += 1
    if removed is None:
        raise ValueError(f"找不到任务 {todo_id}")
    return "\n".join(out) + ("\n" if out else ""), removed


def _insert_todo_into_block(block: str, todo_yaml: str) -> str:
    # insert before end of block, after todos:
    if "    todos:\n" in block or block.rstrip().endswith("todos:"):
        # append after last todo or right after todos:
        if not re.search(r"^      - id:", block, re.M):
            return block.rstrip() + "\n" + todo_yaml
        return block.rstrip() + "\n" + todo_yaml
    # no todos key
    return block.rstrip() + "\n    todos:\n" + todo_yaml


def reschedule_plan_todo(
    chiron: Path,
    *,
    todo_id: str,
    new_date: str,
    week_start: date | None = None,
) -> dict:
    new_date = str(new_date)[:10]
    date.fromisoformat(new_date)  # validate
    path = rixin_store.rixin_dir(chiron) / "plan.yaml"
    text = path.read_text(encoding="utf-8")
    # find which day contains todo
    plan = rixin_store.load_plan(chiron)
    old_ds = None
    for day in plan.get("days") or []:
        ds = str(day.get("date") or "")[:10]
        for t in day.get("todos") or []:
            if t.get("id") == todo_id:
                old_ds = ds
                break
        if old_ds:
            break
    if not old_ds:
        raise ValueError("计划里找不到该任务")
    if old_ds == new_date:
        return workbench_bundle(chiron, week_start)
    s1, e1, block1 = _extract_day_block(text, old_ds)
    block1b, todo_yaml = _remove_todo_from_block(block1, todo_id)
    text2 = text[:s1] + block1b + text[e1:]
    s2, e2, block2 = _extract_day_block(text2, new_date)
    block2b = _insert_todo_into_block(block2, todo_yaml + "\n")
    text3 = text2[:s2] + block2b + text2[e2:]
    path.write_text(text3, encoding="utf-8")
    data = rixin_manage.load_manage(chiron, week_start)
    data.setdefault("sync", {})["dirty"] = True
    rixin_manage.save_manage(chiron, data)
    return workbench_bundle(chiron, week_start)


def reschedule_drift_batch(
    chiron: Path,
    *,
    series_id: str,
    target_date: str | None = None,
    week_start: date | None = None,
) -> dict:
    ws = rixin_manage.week_monday(week_start)
    data = rixin_manage.load_manage(chiron, ws)
    reg = ensure_registry(data)
    meta = next((x for x in reg if x.get("id") == series_id), None)
    if not meta:
        raise ValueError("未知系列")
    target = target_date or rixin_store.rixin_today().isoformat()
    for t in series_tasks(chiron, meta, ws):
        if t.get("drift"):
            reschedule_plan_todo(chiron, todo_id=t["id"], new_date=target, week_start=ws)
    return workbench_bundle(chiron, ws, selected=series_id)


def _heuristic_propose(*, name: str, goal: str, mode: str, existing: list[dict], week_start: date) -> list[dict]:
    """无 LLM 时的可审草案：按目标句拆天，或基于现有任务从下周一开始重排。"""
    today = rixin_store.rixin_today()
    # 周末/已过工作日：从下一执行周一开始铺；周一当天则从周一
    wd = today.weekday()  # 0=Mon
    next_mon = today if wd == 0 else today + timedelta(days=(7 - wd) % 7)
    start = max(week_start, next_mon)
    drafts = []
    if mode == "replan" and existing:
        # keep unfinished (skip deferred), one task per weekday from Monday
        pending = [t for t in existing if not t.get("done") and not t.get("deferred")]
        for i, t in enumerate(pending):
            d = start + timedelta(days=min(i, 4))  # Mon–Fri
            drafts.append({
                "id": t.get("id") or f"draft-{i}",
                "title": t.get("title"),
                "date": d.isoformat(),
                "estimate_min": int(t.get("estimate_min") or 30),
                "track": t.get("track") or "job",
                "kind": t.get("kind") or "review",
                "notes": t.get("notes") or "",
                "keep_id": bool(t.get("id")),
                "selected": True,
            })
        return drafts
    # create: split goal by punctuation / lines into up to 6 tasks
    parts = re.split(r"[\n；;。！？]+", goal or name)
    parts = [p.strip(" ：:") for p in parts if p.strip()]
    if len(parts) < 2:
        parts = [f"{name} · 准备", f"{name} · 练习", f"{name} · 复盘收口"]
    parts = parts[:6]
    for i, title in enumerate(parts):
        d = start + timedelta(days=min(i, 6 - (start - week_start).days))
        drafts.append({
            "id": f"draft-{uuid4().hex[:8]}",
            "title": title[:80],
            "date": d.isoformat(),
            "estimate_min": 45 if i == 0 else 30,
            "track": "job",
            "kind": "review",
            "notes": f"来自系列「{name}」草案",
            "keep_id": False,
            "selected": True,
        })
    return drafts


def _llm_propose(payload: dict) -> list[dict] | None:
    if not AGENT.is_file():
        return None
    try:
        proc = subprocess.run(
            ["node", str(AGENT)],
            input=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            capture_output=True,
            timeout=120,
            env={**os.environ},
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    raw = (proc.stdout or b"").decode("utf-8", errors="replace").strip()
    if proc.returncode != 0 or not raw:
        return None
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return None
    tasks = data.get("tasks") if isinstance(data, dict) else None
    if not isinstance(tasks, list):
        return None
    out = []
    for t in tasks[:12]:
        if not isinstance(t, dict) or not t.get("title"):
            continue
        out.append({
            "id": str(t.get("id") or f"draft-{uuid4().hex[:8]}"),
            "title": str(t["title"])[:80],
            "date": str(t.get("date") or "")[:10],
            "estimate_min": max(10, min(180, int(t.get("estimate_min") or 30))),
            "track": str(t.get("track") or "job"),
            "kind": str(t.get("kind") or "review"),
            "notes": str(t.get("notes") or "")[:200],
            "keep_id": bool(t.get("keep_id")),
            "selected": True,
        })
    return out or None


def propose_series(
    chiron: Path,
    *,
    name: str,
    goal: str = "",
    mode: str = "create",
    series_id: str | None = None,
    week_start: date | None = None,
) -> dict:
    ws = rixin_manage.week_monday(week_start)
    data = rixin_manage.load_manage(chiron, ws)
    reg = ensure_registry(data)
    existing: list[dict] = []
    meta = None
    if series_id:
        meta = next((x for x in reg if x.get("id") == series_id), None)
        if meta:
            existing = series_tasks(chiron, meta, ws)
            name = name or meta.get("zh") or series_id
            goal = goal or meta.get("goal") or ""
    payload = {
        "mode": mode,
        "name": name,
        "goal": goal,
        "week_start": ws.isoformat(),
        "today": rixin_store.rixin_today().isoformat(),
        "existing": existing,
    }
    tasks = _llm_propose(payload)
    source = "llm"
    if tasks is None:
        tasks = _heuristic_propose(name=name, goal=goal, mode=mode, existing=existing, week_start=ws)
        source = "heuristic"
    return {
        "ok": True,
        "source": source,
        "mode": mode,
        "name": name,
        "goal": goal,
        "series_id": series_id,
        "tasks": tasks,
        "note": "草案未写入；勾选采纳后才进计划",
    }


def _todo_yaml(task: dict, series_id: str) -> str:
    tid = task.get("id") if task.get("keep_id") else f"s-{uuid4().hex[:10]}"
    title = str(task.get("title") or "").replace('"', "'")
    notes = str(task.get("notes") or "").replace('"', "'")[:200]
    track = task.get("track") or "job"
    kind = task.get("kind") or "review"
    est = int(task.get("estimate_min") or 30)
    lines = [
        f"      - id: {tid}",
        f"        track: {track}",
        f"        kind: {kind}",
        f'        title: "{title}"',
        f"        estimate_min: {est}",
        f"        series_id: {series_id}",
    ]
    if notes:
        lines.append(f"        notes: {notes}")
    return "\n".join(lines)


def adopt_series_draft(
    chiron: Path,
    *,
    name: str,
    goal: str = "",
    series_id: str | None = None,
    tasks: list[dict],
    replace_unfinished: bool = False,
    week_start: date | None = None,
) -> dict:
    ws = rixin_manage.week_monday(week_start)
    data = rixin_manage.load_manage(chiron, ws)
    reg = ensure_registry(data)
    if not series_id:
        # create series first
        bundle = add_series(chiron, name=name, goal=goal, week_start=ws)
        series_id = bundle["workbench"]["selected"]
        data = rixin_manage.load_manage(chiron, ws)
        reg = ensure_registry(data)
    meta = next((x for x in reg if x.get("id") == series_id), None)
    if not meta:
        raise ValueError("未知系列")
    if goal:
        meta["goal"] = goal[:400]
        data["series"].setdefault(series_id, {})["goal"] = goal[:400]
    selected = [t for t in tasks if t.get("selected", True)]
    if not selected:
        raise ValueError("请至少勾选一条草案")
    path = rixin_store.rixin_dir(chiron) / "plan.yaml"
    text = path.read_text(encoding="utf-8")
    if replace_unfinished and meta:
        # remove unfinished matching todos from week days
        for t in series_tasks(chiron, meta, ws):
            if t.get("done"):
                continue
            try:
                s, e, block = _extract_day_block(text, t["date"])
                block2, _ = _remove_todo_from_block(block, t["id"])
                text = text[:s] + block2 + text[e:]
            except ValueError:
                pass
    # group by date and insert
    by_date: dict[str, list] = {}
    for t in selected:
        ds = str(t.get("date") or "")[:10]
        date.fromisoformat(ds)
        by_date.setdefault(ds, []).append(t)
    for ds, items in by_date.items():
        s, e, block = _extract_day_block(text, ds)
        chunk = "\n".join(_todo_yaml(t, series_id) for t in items) + "\n"
        block2 = _insert_todo_into_block(block, chunk)
        text = text[:s] + block2 + text[e:]
    path.write_text(text, encoding="utf-8")
    data.setdefault("sync", {})["dirty"] = True
    data["registry"] = reg
    rixin_manage.save_manage(chiron, data)
    return workbench_bundle(chiron, ws, selected=series_id)
