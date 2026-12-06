#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""日新 → Apple Calendar（EventKit CLI）。

真源仍是 manage.json / plan.yaml；本模块只算差异并调用本机 tools/rixin-cal/rixin-cal。
不把 iCloud 密码交给服务器。
"""
from __future__ import annotations

import json
import os
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import rixin_manage
import rixin_store

TZ = timezone(timedelta(hours=8))
CAL_NAME = "日新"
CLI = Path(__file__).resolve().parent / "tools" / "rixin-cal" / "rixin-cal"

TRACK_HOUR = {
    "admin": 10,
    "job": 14,
    "gig": 15,
    "skill": 16,
    "body": 12,
    "build": 17,
}

# 日历同步窗口：本周一起算 14 天（覆盖重排到下周的任务）
SYNC_DAYS = 14
# 默认提醒：普通事项提前 15 分钟；起床在整点响
DEFAULT_ALARM_MINUTES = [-15]
WAKE_ALARM_MINUTES = [0]


def _cli_ready() -> tuple[bool, str]:
    if not CLI.is_file():
        return False, f"缺少日历工具：{CLI}"
    if not os.access(CLI, os.X_OK):
        return False, f"日历工具不可执行：{CLI}"
    return True, "ok"


def _iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=TZ)
    return dt.isoformat(timespec="seconds")


def _desired_from_manage(chiron: Path, week_start: date) -> dict[str, dict]:
    data = rixin_manage.load_manage(chiron, week_start)
    out: dict[str, dict] = {}
    for sid, block in (data.get("series") or {}).items():
        for r in block.get("results") or []:
            rid = str(r.get("id") or "")
            if not rid:
                continue
            title = str(r.get("title") or "").strip() or rid
            if r.get("fixed") and r.get("recur") == "daily":
                # plan.yaml 已有「起床锚点」时，跳过 manage 里重复的固定起床
                if rid == "wake" or "起床" in title:
                    continue
                t = str(r.get("time") or "09:00")
                try:
                    hh, mm = [int(x) for x in t.split(":")[:2]]
                except ValueError:
                    hh, mm = 9, 0
                for n in range(SYNC_DAYS):
                    d = week_start + timedelta(days=n)
                    start = datetime(d.year, d.month, d.day, hh, mm, tzinfo=TZ)
                    end = start + timedelta(minutes=15)
                    uid = f"rixin:mgmt:{rid}:{d.isoformat()}"
                    out[uid] = {
                        "uid": uid,
                        "title": title,
                        "start": _iso(start),
                        "end": _iso(end),
                        "notes": f"系列 {sid} · 固定",
                        "source": "manage",
                        "alarmMinutes": list(DEFAULT_ALARM_MINUTES),
                    }
                continue
            ds = r.get("date")
            if not ds:
                continue
            try:
                d = date.fromisoformat(str(ds)[:10])
            except ValueError:
                continue
            t = str(r.get("time") or "14:00")
            try:
                hh, mm = [int(x) for x in t.split(":")[:2]]
            except ValueError:
                hh, mm = 14, 0
            start = datetime(d.year, d.month, d.day, hh, mm, tzinfo=TZ)
            steps = r.get("steps") or []
            dur = max(30, 15 * max(1, len(steps)))
            end = start + timedelta(minutes=dur)
            uid = f"rixin:mgmt:{rid}"
            out[uid] = {
                "uid": uid,
                "title": title,
                "start": _iso(start),
                "end": _iso(end),
                "notes": "\n".join(f"- {s}" for s in steps) if steps else f"系列 {sid}",
                "source": "manage",
                "alarmMinutes": list(DEFAULT_ALARM_MINUTES),
            }
    return out


def _alarm_for_todo(todo: dict) -> list[int]:
    kind = str(todo.get("kind") or "")
    title = str(todo.get("title") or "")
    if kind == "habit" or "起床" in title:
        return list(WAKE_ALARM_MINUTES)
    return list(DEFAULT_ALARM_MINUTES)


def _desired_from_plan(chiron: Path, week_start: date) -> dict[str, dict]:
    plan = rixin_store.load_plan(chiron)
    days = plan.get("days") or []
    out: dict[str, dict] = {}
    want = {(week_start + timedelta(days=n)).isoformat() for n in range(SYNC_DAYS)}
    used: dict[str, int] = {}
    for day in days:
        ds = str(day.get("date") or "")[:10]
        if ds not in want:
            continue
        try:
            d = date.fromisoformat(ds)
        except ValueError:
            continue
        log = rixin_store.load_log(chiron, ds)
        state = log.get("todos") or {}
        for todo in day.get("todos") or []:
            tid = str(todo.get("id") or "")
            if not tid:
                continue
            st = state.get(tid) or {}
            # 已完成 / 已顺延：不进日历，避免旧债与重复
            if st.get("deferred"):
                continue
            if st.get("done") and not st.get("deferred"):
                continue
            title = str(todo.get("title") or "").strip() or tid
            track = str(todo.get("track") or "job")
            est = int(todo.get("estimate_min") or 30)
            est = max(15, min(est, 180))
            base_h = TRACK_HOUR.get(track, 14)
            key = f"{ds}:{base_h}"
            slot = used.get(key, 0)
            used[key] = slot + 1
            start = datetime(d.year, d.month, d.day, base_h, 0, tzinfo=TZ) + timedelta(
                minutes=30 * slot
            )
            end = start + timedelta(minutes=est)
            uid = f"rixin:plan:{ds}:{tid}"
            notes = str(todo.get("notes") or "")[:400]
            ref = todo.get("ref_label") or todo.get("ref_u") or ""
            if ref:
                notes = (notes + f"\n{ref}").strip()
            alarms = _alarm_for_todo(todo)
            out[uid] = {
                "uid": uid,
                "title": title,
                "start": _iso(start),
                "end": _iso(end),
                "notes": notes,
                "source": "plan",
                "alarmMinutes": alarms,
            }
    return out


def desired_events(chiron: Path, week_start: date | None = None) -> dict[str, dict]:
    ws = rixin_manage.week_monday(week_start)
    out = {}
    out.update(_desired_from_plan(chiron, ws))
    out.update(_desired_from_manage(chiron, ws))
    return out


def _fingerprint(ev: dict) -> str:
    alarms = ev.get("alarmMinutes") or DEFAULT_ALARM_MINUTES
    return "|".join(
        [
            str(ev.get("title") or ""),
            str(ev.get("start") or ""),
            str(ev.get("end") or ""),
            str(ev.get("notes") or "")[:120],
            ",".join(str(x) for x in alarms),
        ]
    )


def diff_calendar(chiron: Path, week_start: date | None = None) -> dict:
    ok, msg = _cli_ready()
    ws = rixin_manage.week_monday(week_start)
    data = rixin_manage.load_manage(chiron, ws)
    sync = data.setdefault("sync", {})
    known: dict = dict(sync.get("events") or {})
    desired = desired_events(chiron, ws)
    adds, updates, deletes = [], [], []
    for uid, ev in desired.items():
        prev = known.get(uid)
        fp = _fingerprint(ev)
        if not prev:
            adds.append({**ev, "action": "add"})
        elif str(prev.get("fp") or "") != fp:
            updates.append({**ev, "action": "update", "eventId": prev.get("eventId")})
    for uid, prev in known.items():
        if uid.startswith("rixin:") and uid not in desired:
            deletes.append(
                {
                    "uid": uid,
                    "title": prev.get("title") or uid,
                    "action": "delete",
                    "eventId": prev.get("eventId"),
                }
            )
    return {
        "ok": ok,
        "calendar": CAL_NAME,
        "calendar_enabled": ok,
        "cli_error": None if ok else msg,
        "week_start": ws.isoformat(),
        "adds": adds,
        "updates": updates,
        "deletes": deletes,
        "dirty": bool(adds or updates or deletes or sync.get("dirty")),
        "last_write": sync.get("last_write"),
        "counts": {
            "add": len(adds),
            "update": len(updates),
            "delete": len(deletes),
            "desired": len(desired),
        },
    }


def _run_cli(
    ops: list[dict],
    *,
    wipe: bool = False,
    wipe_from: str | None = None,
    wipe_to: str | None = None,
) -> dict:
    ok, msg = _cli_ready()
    if not ok:
        raise RuntimeError(msg)
    body: dict = {"calendar": CAL_NAME, "ops": ops}
    if wipe:
        body["wipe"] = True
        if wipe_from:
            body["wipeFrom"] = wipe_from
        if wipe_to:
            body["wipeTo"] = wipe_to
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    proc = subprocess.run(
        [str(CLI)],
        input=payload,
        capture_output=True,
        timeout=120,
    )
    raw = (proc.stdout or b"").decode("utf-8", errors="replace").strip()
    if proc.returncode != 0:
        err = (proc.stderr or b"").decode("utf-8", errors="replace").strip() or raw
        try:
            payload = json.loads(raw)
            err = str(payload.get("error") or err)
        except Exception:
            pass
        raise RuntimeError(err or f"rixin-cal exit {proc.returncode}")
    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"rixin-cal bad json: {e}: {raw[:200]}") from e


def write_calendar(
    chiron: Path,
    week_start: date | None = None,
    *,
    wipe_first: bool = False,
) -> dict:
    """写入日历。wipe_first=True 时先清空「日新」日历再按 plan 全量重建。"""
    ws = rixin_manage.week_monday(week_start)
    if wipe_first:
        data = rixin_manage.load_manage(chiron, ws)
        # 去掉 manage 里与 plan 起床锚点重复的固定 09:00「起床」
        body = (data.get("series") or {}).get("body") or {}
        results = [
            r
            for r in (body.get("results") or [])
            if not (
                str(r.get("id") or "") == "wake"
                or "起床" in str(r.get("title") or "")
            )
        ]
        if "body" in (data.get("series") or {}):
            data["series"]["body"]["results"] = results
        data.setdefault("sync", {})["events"] = {}
        data["sync"]["dirty"] = True
        rixin_manage.save_manage(chiron, data)

    preview = diff_calendar(chiron, week_start)
    if not preview.get("calendar_enabled"):
        raise RuntimeError(preview.get("cli_error") or "日历工具不可用")
    desired = desired_events(chiron, ws)
    ops: list[dict] = []
    if wipe_first:
        # 全量重建：只 upsert desired，不再按旧 known 删
        for uid, ev in desired.items():
            ops.append(
                {
                    "op": "upsert",
                    "uid": uid,
                    "title": ev["title"],
                    "start": ev["start"],
                    "end": ev["end"],
                    "notes": ev.get("notes") or "",
                    "alarmMinutes": ev.get("alarmMinutes") or list(DEFAULT_ALARM_MINUTES),
                }
            )
        wipe_from = _iso(datetime(ws.year, ws.month, ws.day, 0, 0, tzinfo=TZ) - timedelta(days=14))
        wipe_to = _iso(
            datetime(ws.year, ws.month, ws.day, 0, 0, tzinfo=TZ)
            + timedelta(days=SYNC_DAYS + 30)
        )
        cli = _run_cli(ops, wipe=True, wipe_from=wipe_from, wipe_to=wipe_to)
        data = rixin_manage.load_manage(chiron, ws)
        sync = data.setdefault("sync", {})
        events: dict = {}
        by_uid = {r.get("uid"): r for r in (cli.get("results") or [])}
        applied = []
        wipe_row = by_uid.get("wipe") or {}
        if wipe_row:
            applied.append({"uid": "wipe", "op": "wipe", "ok": True, "detail": wipe_row.get("error")})
        for uid, ev in desired.items():
            res = by_uid.get(uid) or {}
            if res.get("ok"):
                events[uid] = {
                    "eventId": res.get("eventId"),
                    "fp": _fingerprint(ev),
                    "title": ev.get("title"),
                    "start": ev.get("start"),
                }
                applied.append({"uid": uid, "op": "upsert", "ok": True})
            else:
                applied.append(
                    {"uid": uid, "op": "upsert", "ok": False, "error": res.get("error")}
                )
        sync["events"] = events
        failed = [a for a in applied if a.get("op") != "wipe" and not a.get("ok")]
        if not failed:
            sync["dirty"] = False
            sync["last_write"] = datetime.now(TZ).isoformat(timespec="seconds")
        else:
            sync["dirty"] = True
        rixin_manage.save_manage(chiron, data)
        bundle = rixin_manage.manage_bundle(chiron, ws)
        return {
            "preview": diff_calendar(chiron, ws),
            "applied": applied,
            "manage": bundle,
            "cli": cli,
            "wiped": True,
        }

    for row in preview["adds"] + preview["updates"]:
        ops.append(
            {
                "op": "upsert",
                "uid": row["uid"],
                "title": row["title"],
                "start": row["start"],
                "end": row["end"],
                "notes": row.get("notes") or "",
                "alarmMinutes": row.get("alarmMinutes") or list(DEFAULT_ALARM_MINUTES),
            }
        )
    for row in preview["deletes"]:
        ops.append({"op": "delete", "uid": row["uid"]})
    if not ops:
        data = rixin_manage.load_manage(chiron, ws)
        data.setdefault("sync", {})["dirty"] = False
        rixin_manage.save_manage(chiron, data)
        bundle = rixin_manage.manage_bundle(chiron, ws)
        return {"preview": preview, "applied": [], "manage": bundle, "cli": None}

    cli = _run_cli(ops)
    data = rixin_manage.load_manage(chiron, ws)
    sync = data.setdefault("sync", {})
    events = dict(sync.get("events") or {})
    desired = desired_events(chiron, ws)
    by_uid = {r.get("uid"): r for r in (cli.get("results") or [])}
    applied = []
    for row in preview["adds"] + preview["updates"]:
        uid = row["uid"]
        res = by_uid.get(uid) or {}
        if res.get("ok"):
            events[uid] = {
                "eventId": res.get("eventId"),
                "fp": _fingerprint(desired[uid]),
                "title": row.get("title"),
                "start": row.get("start"),
            }
            applied.append({"uid": uid, "op": "upsert", "ok": True})
        else:
            applied.append(
                {"uid": uid, "op": "upsert", "ok": False, "error": res.get("error")}
            )
    for row in preview["deletes"]:
        uid = row["uid"]
        res = by_uid.get(uid) or {}
        if res.get("ok"):
            events.pop(uid, None)
            applied.append({"uid": uid, "op": "delete", "ok": True})
        else:
            applied.append(
                {"uid": uid, "op": "delete", "ok": False, "error": res.get("error")}
            )
    sync["events"] = events
    failed = [a for a in applied if not a.get("ok")]
    if not failed:
        sync["dirty"] = False
        sync["last_write"] = datetime.now(TZ).isoformat(timespec="seconds")
    else:
        sync["dirty"] = True
    rixin_manage.save_manage(chiron, data)
    bundle = rixin_manage.manage_bundle(chiron, ws)
    return {
        "preview": diff_calendar(chiron, ws),
        "applied": applied,
        "manage": bundle,
        "cli": cli,
    }
