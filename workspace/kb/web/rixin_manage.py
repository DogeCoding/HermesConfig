#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""日新管理页：本周系列 / 未安排 / 用钱摘要（OC-31）。

真源：private/rixin/manage.json（不进图谱；日历经 rixin_calendar + EventKit CLI）。
今日页仍读 plan.yaml；管理页只改本文件。
"""
from __future__ import annotations

import json
import os
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

import rixin_calendar
import rixin_store

TZ = timezone(timedelta(hours=8))
SERIES = (
    ("income", "进账"),
    ("body", "身体"),
    ("learn", "学习"),
    ("build", "做东西"),
)
# 兼容旧调用；动态系列以 manage.json registry 为准（见 rixin_series）
SERIES_IDS = {s[0] for s in SERIES}


def _known_series_ids(data: dict) -> set[str]:
    import rixin_series
    return rixin_series.registry_ids(data) | {s[0] for s in SERIES}


def _now() -> str:
    return datetime.now(TZ).isoformat(timespec="seconds")


def manage_path(chiron: Path) -> Path:
    return rixin_store.rixin_dir(chiron) / "manage.json"


def week_monday(anchor: date | None = None) -> date:
    d = anchor or rixin_store.rixin_today()
    return d - timedelta(days=d.weekday())


def _empty(week_start: date) -> dict:
    import rixin_series
    data = {
        "week_start": week_start.isoformat(),
        "updated": _now(),
        "registry": [dict(x) for x in rixin_series.DEFAULT_REGISTRY],
        "series": {sid: {"zh": zh, "results": []} for sid, zh in SERIES},
        "unscheduled": [],
        "sync": {"dirty": False, "last_write": None, "events": {}},
    }
    rixin_series.ensure_registry(data)
    return data


def _ensure_body_fixed(data: dict) -> dict:
    body = data.setdefault("series", {}).setdefault("body", {"zh": "身体", "results": []})
    results = body.setdefault("results", [])
    if not any(r.get("id") == "wake" for r in results):
        results.insert(
            0,
            {
                "id": "wake",
                "title": "起床",
                "fixed": True,
                "time": "09:00",
                "recur": "daily",
                "date": None,
                "steps": [],
            },
        )
    return data


def load_manage(chiron: Path, week_start: date | None = None) -> dict:
    ws = week_monday(week_start)
    p = manage_path(chiron)
    if not p.is_file():
        data = _empty(ws)
        _ensure_body_fixed(data)
        save_manage(chiron, data)
        return data
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        raw = {}
    if not isinstance(raw, dict):
        raw = {}
    file_ws = str(raw.get("week_start") or ws.isoformat())
    if file_ws != ws.isoformat():
        data = _empty(ws)
        data["unscheduled"] = list(raw.get("unscheduled") or [])
        old_body = ((raw.get("series") or {}).get("body") or {}).get("results") or []
        data["series"]["body"]["results"] = [r for r in old_body if r.get("fixed")]
        _ensure_body_fixed(data)
        save_manage(chiron, data)
        return data
    data = raw
    data.setdefault("week_start", ws.isoformat())
    data.setdefault("series", {})
    import rixin_series
    rixin_series.ensure_registry(data)
    for sid, zh in SERIES:
        data["series"].setdefault(sid, {"zh": zh, "results": []})
        data["series"][sid].setdefault("zh", zh)
        data["series"][sid].setdefault("results", [])
    data.setdefault("unscheduled", [])
    data.setdefault("sync", {"dirty": False, "last_write": None, "events": {}})
    _ensure_body_fixed(data)
    return data


def save_manage(chiron: Path, data: dict) -> dict:
    data["updated"] = _now()
    p = manage_path(chiron)
    p.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    with tempfile.NamedTemporaryFile("w", dir=p.parent, encoding="utf-8", delete=False) as tmp:
        tmp.write(text)
        tmp.flush()
        os.fsync(tmp.fileno())
        tmp_name = tmp.name
    os.replace(tmp_name, p)
    return data


def manage_bundle(chiron: Path, week_start: date | None = None, selected: str | None = None) -> dict:
    import rixin_series
    # workbench_bundle 会再 load；此处先出基础字段，避免循环时重复算日历
    data = load_manage(chiron, week_start)
    ws = week_monday(week_start)
    preview = rixin_calendar.diff_calendar(chiron, ws)
    sync = dict(data.get("sync") or {})
    sync["dirty"] = bool(preview.get("dirty"))
    sync["counts"] = preview.get("counts") or {}
    reg = rixin_series.ensure_registry(data)
    sel = selected or (reg[0]["id"] if reg else None)
    meta = next((x for x in reg if x.get("id") == sel), None)
    tasks = rixin_series.series_tasks(chiron, meta or {}, ws) if meta else []
    return {
        "week_start": data["week_start"],
        "updated": data.get("updated"),
        "registry": reg,
        "series": data.get("series") or {},
        "unscheduled": data.get("unscheduled") or [],
        "sync": sync,
        "money": rixin_store.envelope_view(chiron, ws),
        "calendar_enabled": bool(preview.get("calendar_enabled")),
        "calendar_name": preview.get("calendar") or "日新",
        "calendar_error": preview.get("cli_error"),
        "workbench": {
            "selected": sel,
            "series": meta,
            "tasks": tasks,
            "done": sum(1 for x in tasks if x.get("done")),
            "total": len(tasks),
            "drift": sum(1 for x in tasks if x.get("drift")),
            "today_due": sum(
                1 for x in tasks
                if x.get("date") == rixin_store.rixin_today().isoformat() and not x.get("done")
            ),
        },
    }


def add_result(
    chiron: Path,
    *,
    series_id: str | None,
    title: str,
    date_s: str | None = None,
    time_s: str | None = None,
    week_start: date | None = None,
) -> dict:
    title = (title or "").strip()
    if not title or len(title) > 120:
        raise ValueError("标题需要 1–120 字")
    data = load_manage(chiron, week_start)
    item = {
        "id": f"m-{uuid4().hex[:10]}",
        "title": title,
        "fixed": False,
        "date": date_s,
        "time": time_s,
        "steps": [],
    }
    if series_id:
        if series_id not in _known_series_ids(data):
            raise ValueError("未知系列")
        data.setdefault("series", {}).setdefault(series_id, {"zh": series_id, "results": []})
        results = data["series"][series_id].setdefault("results", [])
        results.append(item)
    else:
        data.setdefault("unscheduled", []).append(
            {"id": item["id"], "title": title, "source": "manage"}
        )
    data.setdefault("sync", {})["dirty"] = True
    save_manage(chiron, data)
    return manage_bundle(chiron, week_start)


def reschedule_result(
    chiron: Path,
    *,
    item_id: str,
    date_s: str | None = None,
    time_s: str | None = None,
    series_id: str | None = None,
    abandon: bool = False,
    week_start: date | None = None,
) -> dict:
    data = load_manage(chiron, week_start)
    found: dict[str, Any] | None = None
    found_series: str | None = None
    uns = data.get("unscheduled") or []
    for i, u in enumerate(list(uns)):
        if u.get("id") == item_id:
            found = dict(u)
            uns.pop(i)
            break
    if not found:
        for sid, block in (data.get("series") or {}).items():
            for j, r in enumerate(list(block.get("results") or [])):
                if r.get("id") == item_id:
                    if r.get("fixed"):
                        raise ValueError("固定项不可改期或放弃")
                    found = dict(r)
                    found_series = sid
                    block["results"].pop(j)
                    break
            if found is not None and found_series is not None:
                break
    if not found:
        raise ValueError("找不到该结果")
    if abandon:
        data.setdefault("sync", {})["dirty"] = True
        save_manage(chiron, data)
        return manage_bundle(chiron, week_start)
    target = series_id or found_series
    if target:
        if target not in _known_series_ids(data):
            raise ValueError("未知系列")
        item = {
            "id": found.get("id"),
            "title": found.get("title"),
            "fixed": False,
            "date": date_s if date_s is not None else found.get("date"),
            "time": time_s if time_s is not None else found.get("time"),
            "steps": list(found.get("steps") or []),
        }
        data.setdefault("series", {}).setdefault(target, {"zh": target, "results": []})
        results = data["series"][target].setdefault("results", [])
        results.append(item)
    else:
        data.setdefault("unscheduled", []).append(
            {
                "id": found.get("id"),
                "title": found.get("title"),
                "source": found.get("source") or "manage",
                "from_date": found.get("date") or found.get("from_date"),
            }
        )
    data.setdefault("sync", {})["dirty"] = True
    save_manage(chiron, data)
    return manage_bundle(chiron, week_start)


def add_step(chiron: Path, *, item_id: str, step: str, week_start: date | None = None) -> dict:
    step = (step or "").strip()
    if not step or len(step) > 160:
        raise ValueError("步骤需要 1–160 字")
    data = load_manage(chiron, week_start)
    for block in (data.get("series") or {}).values():
        for r in block.get("results") or []:
            if r.get("id") == item_id:
                if r.get("fixed"):
                    raise ValueError("固定项不加步骤")
                r.setdefault("steps", []).append(step)
                data.setdefault("sync", {})["dirty"] = True
                save_manage(chiron, data)
                return manage_bundle(chiron, week_start)
    raise ValueError("找不到该结果")
