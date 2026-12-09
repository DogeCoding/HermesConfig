#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""日新 RIXIN store：plan / 每日日志 / 统计 / 台账（KB Runtime 兄弟模块，对齐 learn_store）。

数据全部落在 Chiron private/rixin/（git-crypt 加密）：
- plan.yaml          90 天计划（generate_rixin_plan.py 生成，YAML 子集语法复用 learn_store 解析器）
- log/YYYY-MM-DD.json 每日日志（todos 完成态 + 12 项指标 + 一句话日记）
- ledger.json        债务台账 + 现金基线 + 信封分配（现金流与日志 income/expense 同源）
- manage.yaml        本周系列编排（rixin_manage；日历写入另期）
- reviews/           周复盘草稿
"""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import learn_store

TZ = timezone(timedelta(hours=8))

METRIC_FIELDS = [
    "apply", "outreach", "interview", "retro",
    "learn_min", "speaking_min", "fitness_min",
    "game_min", "drama_min",
    "income", "expense",
]
METRIC_INTS = set(METRIC_FIELDS)  # 全部为整数步进；wake/mood/note/diet/收支类别 单独处理
DIET_STATUS = {"ok", "over", "out"}  # 按计划 / 多吃了 / 外食或暴食
# 日花费类别 = 周信封（对齐管理页用钱）；含月度 AI 订阅/购买
EXPENSE_CATS = {"food", "betel_smoke", "fun", "transit", "daily", "ai", "other"}
INCOME_CATS = {"job", "gig", "benefit", "other_in"}
EXPENSE_CAT_ZH = {
    "food": "餐饮",
    "betel_smoke": "烟槟榔",
    "fun": "娱乐",
    "transit": "交通",
    "daily": "日常生活品",
    "ai": "AI订阅",
    "other": "其他",
}
INCOME_CAT_ZH = {
    "job": "工资", "gig": "兼职", "benefit": "补助提取", "other_in": "其他",
}
# 用钱信封（不配房租）：餐饮 / 烟槟榔 / 娱乐 / 交通 / 日常生活品 / AI订阅 / 其他
ENVELOPE_IDS = ("food", "betel_smoke", "fun", "transit", "daily", "ai", "other")
ENVELOPE_ZH = {
    "food": "餐饮",
    "betel_smoke": "烟槟榔",
    "fun": "娱乐",
    "transit": "交通",
    "daily": "日常生活品",
    "ai": "AI订阅",
    "other": "其他",
}
EXPENSE_TO_ENVELOPE = {
    "food": "food",
    "betel_smoke": "betel_smoke",
    "fun": "fun",
    "transit": "transit",
    "daily": "daily",
    "ai": "ai",
    "other": "other",
    # 旧日志类别
    "other_out": "other",
    "housing": "other",
}


def normalize_expenses(metrics: dict | None) -> list[dict]:
    """统一为 [{amount, cat, note}, ...]；兼容旧版单笔 expense/_cat/_note。"""
    m = metrics or {}
    raw = m.get("expenses")
    out: list[dict] = []
    if isinstance(raw, list) and raw:
        for item in raw:
            if not isinstance(item, dict):
                continue
            try:
                amt = max(0, int(item.get("amount") or 0))
            except (TypeError, ValueError):
                amt = 0
            cat = str(item.get("cat") or "")
            if cat and cat not in EXPENSE_CATS:
                cat = EXPENSE_TO_ENVELOPE.get(cat, "other")
            note = str(item.get("note") or "")[:80]
            # 保留空行作「加一笔」草稿；合计仍只加 amount
            out.append({"amount": amt, "cat": cat, "note": note})
        return out
    if m.get("expense") is not None or m.get("expense_cat") or m.get("expense_note"):
        try:
            amt = max(0, int(m.get("expense") or 0))
        except (TypeError, ValueError):
            amt = 0
        cat = str(m.get("expense_cat") or "")
        if cat and cat not in EXPENSE_CATS:
            cat = EXPENSE_TO_ENVELOPE.get(cat, "other")
        note = str(m.get("expense_note") or "")[:80]
        if amt or cat or note:
            return [{"amount": amt, "cat": cat, "note": note}]
    return []


def expense_sum(metrics: dict | None) -> int:
    return sum(int(x.get("amount") or 0) for x in normalize_expenses(metrics))
# 娱乐文字字段（落在 log 顶层 leisure，非 metrics）
LEISURE_KEYS = ("drama_title", "drama_note", "game_title")
MEAL_KEYS = (
    "week", "label", "dish", "veg", "carb", "how", "buy", "video", "tip", "icon", "next_hint",
)

TRACKS = ["job", "gig", "skill", "admin", "body"]
TRACK_ZH = {"job": "求职", "gig": "接单", "skill": "技能", "admin": "行政", "body": "身体"}
TRACK_WEIGHT = {"job": "50%", "gig": "25%", "skill": "15%", "admin": "机动", "body": "底线"}


def _now() -> str:
    return datetime.now(TZ).replace(microsecond=0).isoformat()


# 日新业务日切分：06:00 前仍属前一日（深夜/凌晨结算，对齐晚睡作息）
DAY_ROLLOVER_HOUR = 6


def rixin_today(now: datetime | None = None) -> date:
    """业务「今天」：Asia/Shanghai，未到 DAY_ROLLOVER_HOUR 则回退一日。"""
    n = now or datetime.now(TZ)
    if n.tzinfo is None:
        n = n.replace(tzinfo=TZ)
    else:
        n = n.astimezone(TZ)
    d = n.date()
    if n.hour < DAY_ROLLOVER_HOUR:
        return d - timedelta(days=1)
    return d


def rixin_dir(chiron: Path) -> Path:
    return chiron / "private" / "rixin"


# ---------------------------------------------------------------- plan

def load_plan(chiron: Path) -> dict:
    p = rixin_dir(chiron) / "plan.yaml"
    if not p.is_file():
        return {"id": None, "days": []}
    return learn_store.parse_curriculum_yaml(p.read_text(encoding="utf-8"))


def plan_day(plan: dict, ds: str) -> dict | None:
    for d in plan.get("days") or []:
        if d.get("date") == ds:
            return d
    return None


# ---------------------------------------------------------------- 每日日志

def log_path(chiron: Path, ds: str) -> Path:
    return rixin_dir(chiron) / "log" / f"{ds}.json"


def load_log(chiron: Path, ds: str) -> dict:
    p = log_path(chiron, ds)
    if not p.is_file():
        return {"date": ds, "todos": {}, "metrics": {}, "note": "", "updated": None}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {"date": ds, "todos": {}, "metrics": {}, "note": "", "updated": None}


def save_log(chiron: Path, ds: str, data: dict) -> dict:
    d = rixin_dir(chiron) / "log"
    d.mkdir(parents=True, exist_ok=True)
    data["date"] = ds
    data["updated"] = _now()
    log_path(chiron, ds).write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


# 打卡联动指标：勾掉 todo 时自动累加对应指标（取消勾选减回，done 翻转幂等 ±）
# kind → (metric_key, 量来源)：estimate=取 todo 时长(分钟)，one=计 1 次
LINKED_METRIC = {
    "speaking": ("speaking_min", "estimate"),
    "read": ("learn_min", "estimate"),
    "code": ("learn_min", "estimate"),
    "course": ("learn_min", "estimate"),
    "fitness": ("fitness_min", "estimate"),
    "apply": ("apply", "one"),
    "outreach": ("outreach", "one"),
    "interview": ("interview", "one"),
    "review": ("retro", "one"),
}


# 起床目标默认；标题含「起床锚点 HH:MM」时覆盖
WAKE_TARGET_DEFAULT = "12:00"


def is_wake_todo(todo: dict | None) -> bool:
    if not todo:
        return False
    tid = str(todo.get("id") or "")
    title = str(todo.get("title") or "")
    return "wake" in tid or "起床锚点" in title


def wake_target_of(todo: dict | None) -> str:
    title = str((todo or {}).get("title") or "")
    import re
    m = re.search(r"(\d{1,2}:\d{2})", title)
    if m:
        hh, mm = m.group(1).split(":")
        return f"{int(hh):02d}:{int(mm):02d}"
    return WAKE_TARGET_DEFAULT


def defer_limit(n_non_wake: int) -> int:
    """≤1/3、至少 1、最多 2（无非起床项则为 0）。"""
    if n_non_wake <= 0:
        return 0
    return max(1, min(2, max(n_non_wake // 3, 1)))


def _plan_todo(chiron: Path, ds: str, todo_id: str) -> dict | None:
    day = plan_day(load_plan(chiron), ds)
    return next((t for t in (day or {}).get("todos") or [] if t.get("id") == todo_id), None)


def _apply_link_metric(log: dict, todo: dict | None, done: bool, was_done: bool) -> None:
    if done == was_done:
        return
    link = LINKED_METRIC.get((todo or {}).get("kind") or "")
    if not link:
        return
    key, mode = link
    amt = int((todo or {}).get("estimate_min") or 0) if mode == "estimate" else 1
    if amt <= 0:
        return
    metrics = log.setdefault("metrics", {})
    auto = log.setdefault("metrics_auto", {})
    delta = amt if done else -amt
    metrics[key] = max(0, int(metrics.get(key) or 0) + delta)
    auto[key] = max(0, int(auto.get(key) or 0) + delta)


def _find_todo(chiron: Path, ds: str, todo_id: str, log: dict | None = None) -> dict | None:
    todo = _plan_todo(chiron, ds, todo_id)
    if todo:
        return todo
    # 学习顺延：完成/延后时 id 可能来自 slide 源日课表
    src = skill_source_date(chiron, ds)
    if src != ds:
        todo = _plan_todo(chiron, src, todo_id)
        if todo:
            return todo
    lg = log if log is not None else load_log(chiron, ds)
    hit = next((c for c in (lg.get("carry_ins") or []) if c.get("id") == todo_id), None)
    if hit:
        return hit
    return next((e for e in (lg.get("extras") or []) if e.get("id") == todo_id), None)


# ---------------------------------------------------------------- 学习轨顺延（skill slide）

def skill_slide_path(chiron: Path) -> Path:
    return rixin_dir(chiron) / "skill_slide.json"


def load_skill_slide(chiron: Path) -> dict:
    p = skill_slide_path(chiron)
    if not p.is_file():
        return {"days": 0, "slid_dates": [], "updated": None}
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"days": 0, "slid_dates": [], "updated": None}
    if not isinstance(data, dict):
        return {"days": 0, "slid_dates": [], "updated": None}
    data.setdefault("days", 0)
    data.setdefault("slid_dates", [])
    return data


def save_skill_slide(chiron: Path, data: dict) -> dict:
    data["updated"] = _now()
    skill_slide_path(chiron).write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return data


def is_skill_todo(t: dict | None) -> bool:
    """Flutter / Agent / 口语等学习轨（行政延后不走此逻辑）。"""
    if not t:
        return False
    if t.get("track") == "skill":
        return True
    if t.get("curriculum_id") in ("flutter-p7", "agent-job"):
        return True
    if t.get("kind") == "speaking":
        return True
    return False


def skill_source_date(chiron: Path, ds: str) -> str:
    n = int(load_skill_slide(chiron).get("days") or 0)
    if n <= 0:
        return ds
    try:
        return (date.fromisoformat(ds) - timedelta(days=n)).isoformat()
    except ValueError:
        return ds


def bump_skill_slide(chiron: Path, ds: str) -> dict:
    """同一日历日最多 +1；整轨学习顺延一天。"""
    slide = load_skill_slide(chiron)
    dates = [str(x) for x in (slide.get("slid_dates") or [])]
    if ds in dates:
        return slide
    slide["days"] = int(slide.get("days") or 0) + 1
    dates.append(ds)
    slide["slid_dates"] = dates
    return save_skill_slide(chiron, slide)


def plan_skill_todos(chiron: Path, ds: str) -> list[dict]:
    """当日应展示的学习课（已应用 slide 映射）。"""
    plan = load_plan(chiron)
    src = skill_source_date(chiron, ds)
    day = plan_day(plan, src)
    return [t for t in (day or {}).get("todos") or [] if is_skill_todo(t)]


def _mark_skill_deferred(chiron: Path, ds: str, skills: list[dict]) -> dict:
    """标记学习项为已延后/已处理，不写 skill carry_ins。"""
    log = load_log(chiron, ds)
    todos_state = log.setdefault("todos", {})
    try:
        defer_to = (date.fromisoformat(ds) + timedelta(days=1)).isoformat()
    except ValueError:
        defer_to = ds
    for t in skills:
        tid = t.get("id")
        if not tid:
            continue
        prev = todos_state.get(tid) or {}
        if prev.get("done") and not prev.get("deferred"):
            continue
        if prev.get("deferred"):
            continue
        defer_count = int(t.get("defer_count") or prev.get("defer_count") or 0) + 1
        todos_state[tid] = {
            "done": False,
            "deferred": True,
            "at": _now(),
            "defer_to": defer_to,
            "defer_count": min(defer_count, 2),
            "from_date": t.get("from_date") or ds,
            "origin_id": t.get("origin_id") or tid,
            "skill_slide": True,
        }
    return save_log(chiron, ds, log)


def skip_skill_day(chiron: Path, ds: str) -> dict:
    """今天学不动：学习整轨顺延，明天续同一课，不叠新课。"""
    skills = plan_skill_todos(chiron, ds)
    if not skills:
        # 仍允许 bump（空日也占一格顺延），避免卡死
        bump_skill_slide(chiron, ds)
        return load_log(chiron, ds)
    log = _mark_skill_deferred(chiron, ds, skills)
    bump_skill_slide(chiron, ds)
    return log


def add_extra_todo(
    chiron: Path,
    ds: str,
    *,
    title: str,
    track: str = "admin",
    kind: str = "errand",
    estimate_min: int = 30,
    notes: str = "",
) -> dict:
    """当日临时 TODO，写入 log.extras（不改 plan.yaml；compile 不冲掉）。"""
    import secrets

    title = (title or "").strip()
    if not title:
        raise ValueError("需要 title")
    track = (track or "admin").strip() or "admin"
    kind = (kind or "errand").strip() or "errand"
    try:
        mins = max(0, min(int(estimate_min or 0), 480))
    except (TypeError, ValueError):
        mins = 30
    log = load_log(chiron, ds)
    extras = log.setdefault("extras", [])
    tid = f"extra-{ds}-{secrets.token_hex(3)}"
    extras.append(
        {
            "id": tid,
            "track": track,
            "kind": kind,
            "title": title[:120],
            "estimate_min": mins,
            "notes": (notes or "").strip()[:500],
            "source": "extra",
        }
    )
    save_log(chiron, ds, log)
    return log


def remove_extra_todo(chiron: Path, ds: str, todo_id: str) -> dict:
    """删除当日 extras 条目（并清 todos 状态）。"""
    log = load_log(chiron, ds)
    extras = log.get("extras") or []
    new_extras = [e for e in extras if e.get("id") != todo_id]
    if len(new_extras) == len(extras):
        raise ValueError("不是 extras 条目或不存在")
    log["extras"] = new_extras
    todos = log.get("todos") or {}
    if todo_id in todos:
        del todos[todo_id]
    save_log(chiron, ds, log)
    return log


def _remove_carry_from(chiron: Path, defer_to: str, carry_id: str) -> None:
    if not defer_to or not carry_id:
        return
    tmr = load_log(chiron, defer_to)
    carries = [c for c in (tmr.get("carry_ins") or []) if c.get("id") != carry_id]
    if len(carries) != len(tmr.get("carry_ins") or []):
        tmr["carry_ins"] = carries
        save_log(chiron, defer_to, tmr)


def set_todo_done(chiron: Path, ds: str, todo_id: str, done: bool) -> dict:
    """勾选完成。起床直勾 = 达标（wake_hit）；取消勾选清 deferred/wake_hit。"""
    log = load_log(chiron, ds)
    todos = log.setdefault("todos", {})
    prev = todos.get(todo_id) or {}
    was_done = bool(prev.get("done")) and not bool(prev.get("deferred"))
    todo = _find_todo(chiron, ds, todo_id, log)
    if done:
        # 若曾延后，清掉明日 carry
        if prev.get("deferred") and prev.get("defer_to"):
            origin = prev.get("origin_id") or todo_id
            _remove_carry_from(chiron, prev["defer_to"], f"carry-{ds}-{origin}")
        entry = {"done": True, "at": _now(), "deferred": False}
        if is_wake_todo(todo):
            entry["wake_hit"] = True
            metrics = log.setdefault("metrics", {})
            if not metrics.get("wake"):
                metrics["wake"] = wake_target_of(todo)
        for k in ("from_date", "origin_id", "defer_count"):
            if prev.get(k) is not None:
                entry[k] = prev[k]
        todos[todo_id] = entry
    else:
        todos.pop(todo_id, None)
    _apply_link_metric(log, todo, done, was_done)
    return save_log(chiron, ds, log)


def complete_wake_actual(chiron: Path, ds: str, todo_id: str, wake: str) -> dict:
    """摘要填写实际起床：TODO 完成；wake_hit = 实际 ≤ 目标。"""
    todo = _plan_todo(chiron, ds, todo_id)
    if not is_wake_todo(todo):
        raise ValueError("不是起床锚点任务")
    w = str(wake or "").strip()[:5]
    if len(w) != 5 or w[2] != ":":
        raise ValueError("起床时间格式应为 HH:MM")
    target = wake_target_of(todo)
    hit = w <= target
    log = load_log(chiron, ds)
    todos = log.setdefault("todos", {})
    prev = todos.get(todo_id) or {}
    was_done = bool(prev.get("done"))
    todos[todo_id] = {
        "done": True,
        "at": _now(),
        "deferred": False,
        "wake_hit": hit,
        "wake_actual": w,
    }
    metrics = log.setdefault("metrics", {})
    metrics["wake"] = w
    _apply_link_metric(log, todo, True, was_done)
    return save_log(chiron, ds, log)


def defer_todo(chiron: Path, ds: str, todo_id: str) -> dict:
    """手动挪到明天；起床禁延；连延最多 2 次。

    学习轨（skill）：整轨顺延（slide+1），不写 carry、不叠明日新课。
    行政/求职等：仍写入明日 carry_ins。
    延后条数不封顶（可继续滚次日）；超过 defer_limit 则当日不能落印（见 seal_status）。
    """
    plan = load_plan(chiron)
    day = plan_day(plan, ds)
    log = load_log(chiron, ds)
    todos_state = log.setdefault("todos", {})
    # 找计划项（含 slide 源日）或今日 carry_in / extras
    todo = _find_todo(chiron, ds, todo_id, log)
    if not todo:
        raise ValueError("找不到该任务")
    if is_wake_todo(todo):
        raise ValueError("起床锚点不能延后，请直勾达标或填写实际起床时间")
    prev = todos_state.get(todo_id) or {}
    if prev.get("done") and not prev.get("deferred"):
        raise ValueError("已完成的任务无需延后")
    if prev.get("deferred"):
        raise ValueError("已经延后过了")

    # —— 学习轨：整轨顺延，禁止 skill carry 叠课 ——
    if is_skill_todo(todo):
        skills = plan_skill_todos(chiron, ds)
        if not any(t.get("id") == todo_id for t in skills):
            skills = [todo]
        log = _mark_skill_deferred(chiron, ds, skills)
        bump_skill_slide(chiron, ds)
        return log

    defer_count = int(todo.get("defer_count") or prev.get("defer_count") or 0) + 1
    if defer_count > 2:
        raise ValueError("同一事项最多连延 2 次，请改日程或放弃")
    origin_id = todo.get("origin_id") or todo_id
    from_date = todo.get("from_date") or ds
    try:
        defer_to = (date.fromisoformat(ds) + timedelta(days=1)).isoformat()
    except ValueError as exc:
        raise ValueError("日期无效") from exc
    todos_state[todo_id] = {
        "done": False,
        "deferred": True,
        "at": _now(),
        "defer_to": defer_to,
        "defer_count": defer_count,
        "from_date": from_date,
        "origin_id": origin_id,
    }
    # 写入明日 carry_ins（仅非 skill）
    tmr = load_log(chiron, defer_to)
    carries = tmr.setdefault("carry_ins", [])
    carry_id = f"carry-{ds}-{origin_id}"
    carries = [c for c in carries if c.get("id") != carry_id]
    carries.append({
        "id": carry_id,
        "origin_id": origin_id,
        "from_date": ds,
        "defer_count": defer_count,
        "track": todo.get("track") or "admin",
        "kind": todo.get("kind") or "errand",
        "title": f"昨日延后 · {todo.get('title') or origin_id}",
        "estimate_min": todo.get("estimate_min") or 30,
        "notes": todo.get("notes") or "",
        "milestone": todo.get("milestone"),
        "ref_u": todo.get("ref_u"),
        "ref_label": todo.get("ref_label"),
    })
    tmr["carry_ins"] = carries
    save_log(chiron, defer_to, tmr)
    return save_log(chiron, ds, log)


def save_metrics(chiron: Path, ds: str, metrics: dict, note: str | None) -> dict:
    """提交晚间 30 秒：只接受白名单字段，数值项强制为非负整数。"""
    log = load_log(chiron, ds)
    cur = log.setdefault("metrics", {})
    for k in METRIC_FIELDS:
        if k in metrics:
            try:
                cur[k] = max(0, int(metrics[k]))
                # 手动调到低于联动累计时，联动徽标同步收敛（不虚标）
                auto = log.get("metrics_auto")
                if auto and k in auto:
                    auto[k] = min(int(auto[k] or 0), cur[k])
            except (TypeError, ValueError):
                continue
    if "wake" in metrics:
        w = str(metrics["wake"])[:5]
        if len(w) == 5 and w[2] == ":":
            cur["wake"] = w
            # 回顾里改起床时间 → 同步起床锚点 TODO（未达标但已完成）
            day = plan_day(load_plan(chiron), ds)
            wake_todo = next(
                (t for t in ((day or {}).get("todos") or []) if is_wake_todo(t)),
                None,
            )
            if wake_todo:
                todos = log.setdefault("todos", {})
                prev = todos.get(wake_todo["id"]) or {}
                was_done = bool(prev.get("done")) and not bool(prev.get("deferred"))
                todos[wake_todo["id"]] = {
                    "done": True,
                    "at": _now(),
                    "deferred": False,
                    "wake_hit": w <= wake_target_of(wake_todo),
                    "wake_actual": w,
                }
                _apply_link_metric(log, wake_todo, True, was_done)
    if "mood" in metrics:
        try:
            m = int(metrics["mood"])
            if 1 <= m <= 5:
                cur["mood"] = m
        except (TypeError, ValueError):
            pass
    if "diet_status" in metrics:
        ds_status = str(metrics["diet_status"] or "")
        if ds_status in DIET_STATUS:
            cur["diet_status"] = ds_status
        elif ds_status == "":
            cur.pop("diet_status", None)
    if "diet_note" in metrics:
        cur["diet_note"] = str(metrics["diet_note"] or "")[:200]
    if "expenses" in metrics:
        cleaned = normalize_expenses({"expenses": metrics.get("expenses")})
        cur["expenses"] = cleaned
        cur["expense"] = sum(int(x["amount"]) for x in cleaned)
        cur.pop("expense_cat", None)
        cur.pop("expense_note", None)
    elif "expense" in metrics and "expenses" not in metrics:
        # 仅改总额且无明细时：若已有多笔则重算总额，否则写兼容单笔
        try:
            amt = max(0, int(metrics["expense"]))
        except (TypeError, ValueError):
            amt = 0
        if cur.get("expenses"):
            cur["expense"] = expense_sum(cur)
        else:
            cur["expense"] = amt
    if "income_cat" in metrics:
        v = str(metrics["income_cat"] or "")
        if v in INCOME_CATS:
            cur["income_cat"] = v
        elif v == "":
            cur.pop("income_cat", None)
    if "income_note" in metrics:
        cur["income_note"] = str(metrics["income_note"] or "")[:80]
    if note is not None:
        log["note"] = str(note)[:800]
    if "note_milestone" in metrics:
        log["note_milestone"] = bool(metrics["note_milestone"])
    if "tomorrow" in metrics:
        log["tomorrow"] = str(metrics["tomorrow"])[:120]
    if any(k in metrics for k in LEISURE_KEYS) or "leisure" in metrics:
        leisure = log.setdefault("leisure", {})
        src = metrics.get("leisure") if isinstance(metrics.get("leisure"), dict) else metrics
        for k in LEISURE_KEYS:
            if k in src:
                lim = 80 if k.endswith("_title") else 400
                leisure[k] = str(src.get(k) or "")[:lim]
    return save_log(chiron, ds, log)


def _meal_from_day(day: dict | None) -> dict | None:
    """从 plan day 的 meal_* 压平字段还原 meal 对象。"""
    if not day:
        return None
    meal = {}
    for k in MEAL_KEYS:
        v = day.get(f"meal_{k}")
        if v:
            meal[k] = v
    return meal or None


# ---------------------------------------------------------------- 合并视图

def _enrich_todo_item(t: dict, st: dict, nodes: dict) -> dict:
    deferred = bool(st.get("deferred"))
    done = bool(st.get("done")) and not deferred
    handled = done or deferred
    item = {
        **t,
        "done": done,
        "deferred": deferred,
        "handled": handled,
        "done_at": st.get("at"),
        "wake_hit": st.get("wake_hit"),
        "wake_actual": st.get("wake_actual"),
        "defer_count": int(st.get("defer_count") or t.get("defer_count") or 0),
        "defer_to": st.get("defer_to"),
        "from_date": st.get("from_date") or t.get("from_date"),
        "is_wake": is_wake_todo(t),
        "wake_target": wake_target_of(t) if is_wake_todo(t) else None,
        "can_defer": False,  # 下面批量算
        "skill_slide": bool(st.get("skill_slide")),
    }
    nid = t.get("node_id")
    if nid and nid in nodes:
        item["node_title"] = nodes[nid].get("title")
        item["node_blurb"] = nodes[nid].get("blurb")
        item.setdefault("graph_id", nodes[nid].get("graph_id"))
    return item


def seal_status(todos: list[dict]) -> dict:
    """落印：全部已处理 + 起床已完成 + 延后未超限。"""
    if not todos:
        return {"seal_ok": False, "seal_kind": None, "deferred_n": 0, "defer_limit": 0,
                "handled": 0, "all_done": False}
    n_non_wake = sum(1 for t in todos if not t.get("is_wake"))
    limit = defer_limit(n_non_wake)
    deferred_n = sum(1 for t in todos if t.get("deferred"))
    handled_n = sum(1 for t in todos if t.get("handled"))
    wake_ok = all(t.get("done") for t in todos if t.get("is_wake"))
    # 无起床项则视为起床条件满足
    if not any(t.get("is_wake") for t in todos):
        wake_ok = True
    all_handled = handled_n == len(todos)
    under_limit = deferred_n <= limit
    seal_ok = all_handled and wake_ok and under_limit
    if not seal_ok:
        kind = None
    elif deferred_n == 0:
        kind = "perfect"  # 全勤
    else:
        kind = "accounted"  # 有交代
    return {
        "seal_ok": seal_ok,
        "seal_kind": kind,
        "deferred_n": deferred_n,
        "defer_limit": limit,
        "handled": handled_n,
        "all_done": seal_ok,  # 兼容旧字段：能落印即 all_done
        "perfect": kind == "perfect",
    }


def enrich_day(chiron: Path, ds: str) -> dict:
    """当日完整视图：plan todos + carry_ins + 完成/延后 + 落印状态。

    学习轨按 skill_slide 映射到源日课表，禁止与「昨日延后·学卡」叠新课。
    """
    plan = load_plan(chiron)
    day = plan_day(plan, ds)
    log = load_log(chiron, ds)
    state = log.get("todos") or {}
    nodes = learn_store._node_index(chiron)
    slide = load_skill_slide(chiron)
    slide_n = int(slide.get("days") or 0)
    src_ds = skill_source_date(chiron, ds)
    todos: list[dict] = []
    # 非学习：用日历当日 plan
    for t in (day or {}).get("todos") or []:
        if is_skill_todo(t):
            continue
        todos.append(_enrich_todo_item(t, state.get(t["id"]) or {}, nodes))
    # 学习：用 slide 源日 plan（可能与日历日相同）
    src_day = day if src_ds == ds else plan_day(plan, src_ds)
    for t in (src_day or {}).get("todos") or []:
        if not is_skill_todo(t):
            continue
        item = _enrich_todo_item(t, state.get(t["id"]) or {}, nodes)
        if slide_n and src_ds != ds:
            item["skill_slid"] = True
            item["skill_source_date"] = src_ds
            # 文案：续课而非「昨日延后」堆叠
            title = item.get("title") or ""
            if not title.startswith("续课 ·"):
                item["title"] = f"续课 · {title}"
        todos.append(item)
    # carry：过滤历史 skill carry（行政照常）
    for c in log.get("carry_ins") or []:
        if is_skill_todo(c):
            continue
        todos.append(_enrich_todo_item(c, state.get(c["id"]) or {}, nodes))
    for e in log.get("extras") or []:
        item = _enrich_todo_item(e, state.get(e["id"]) or {}, nodes)
        item["is_extra"] = True
        item["can_delete"] = True
        todos.append(item)
    seal = seal_status(todos)
    # can_defer：非起床、未完成、未延后、未超连延——不因日额度禁止（超额只挡落印）
    deferred_n = seal["deferred_n"]
    limit = seal["defer_limit"]
    over_limit = deferred_n > limit
    for t in todos:
        if t.get("is_wake") or t.get("done") or t.get("deferred"):
            t["can_defer"] = False
        elif int(t.get("defer_count") or 0) >= 2:
            t["can_defer"] = False
        else:
            t["can_defer"] = True
            t["defer_would_block_seal"] = (deferred_n + 1) > limit
            if is_skill_todo(t):
                t["defer_is_skill_slide"] = True
    done_n = sum(1 for t in todos if t["done"])
    try:
        wd = date.fromisoformat(ds)
        label_date = f"{wd.month}月{wd.day}日 周{WD_ZH[wd.weekday()]}"
    except ValueError:
        label_date = ds
    return {
        "date": ds,
        "label_date": label_date,
        "label": (day or {}).get("label") or "",
        "intensity": (day or {}).get("intensity") or 0,
        "in_plan": day is not None or bool(log.get("carry_ins")) or bool(log.get("extras")),
        "todos": todos,
        "done": seal["handled"],  # 进度条用「已处理」
        "done_strict": done_n,
        "total": len(todos),
        "deferred_n": seal["deferred_n"],
        "defer_limit": seal["defer_limit"],
        "defer_over_limit": over_limit,
        "seal_ok": seal["seal_ok"],
        "seal_kind": seal["seal_kind"],
        "all_done": seal["all_done"],
        "skill_slide_days": slide_n,
        "skill_source_date": src_ds if slide_n else None,
        "metrics": log.get("metrics") or {},
        "metrics_auto": log.get("metrics_auto") or {},
        "meal": _meal_from_day(day),
        "note": log.get("note") or "",
        "note_milestone": bool(log.get("note_milestone")),
        "tomorrow": log.get("tomorrow") or "",
        "leisure": log.get("leisure") or {},
        "media": log.get("media") or [],
    }


def week_bundle(chiron: Path, anchor: date | None = None) -> dict:
    today = rixin_today()
    if anchor is None:
        anchor = today
    monday = anchor - timedelta(days=anchor.weekday())
    days = []
    for i in range(7):
        d = monday + timedelta(days=i)
        days.append(enrich_day(chiron, d.isoformat()))
    done = sum(x["done"] for x in days)
    total = sum(x["total"] for x in days)
    return {
        "monday": monday.isoformat(),
        "sunday": (monday + timedelta(days=6)).isoformat(),
        "today": today.isoformat(),
        "day_rollover_hour": DAY_ROLLOVER_HOUR,
        "days": days,
        "done": done,
        "total": total,
        "rate": round(done / total, 3) if total else 0,
    }


WD_ZH = ["一", "二", "三", "四", "五", "六", "日"]


# ---------------------------------------------------------------- 台账

def load_ledger(chiron: Path) -> dict:
    p = rixin_dir(chiron) / "ledger.json"
    if not p.is_file():
        return {"debts": [], "cash": {"on_hand": 0, "monthly_burn": 0}, "cashflow": [], "updated": None}
    return json.loads(p.read_text(encoding="utf-8"))


def save_ledger(chiron: Path, data: dict) -> dict:
    data["updated"] = _now()
    (rixin_dir(chiron) / "ledger.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


def update_debt(chiron: Path, debt_id: str, patch: dict, history_note: str | None) -> dict:
    ledger = load_ledger(chiron)
    for d in ledger.get("debts") or []:
        if d.get("id") == debt_id:
            for k in ("status", "status_zh", "plan", "balance"):
                if k in patch:
                    d[k] = patch[k]
            if history_note:
                d.setdefault("history", []).append({"at": _now(), "note": str(history_note)[:300]})
            break
    return save_ledger(chiron, ledger)


def update_cash(chiron: Path, on_hand: float | None, monthly_burn: float | None) -> dict:
    ledger = load_ledger(chiron)
    cash = ledger.setdefault("cash", {})
    if on_hand is not None:
        cash["on_hand"] = max(0, int(on_hand))
        cash["baseline_date"] = date.today().isoformat()
    if monthly_burn is not None:
        cash["monthly_burn"] = max(0, int(monthly_burn))
    return save_ledger(chiron, ledger)


def cash_now(chiron: Path) -> tuple[int, int]:
    """当前现金 = 基线 + 基线日起日志净流入（income − expense，同源不重复录入）。"""
    ledger = load_ledger(chiron)
    cash = ledger.get("cash") or {}
    base = int(cash.get("on_hand") or 0)
    burn = int(cash.get("monthly_burn") or 0)
    baseline = cash.get("baseline_date") or "0000-00-00"
    net = 0
    log_dir = rixin_dir(chiron) / "log"
    if log_dir.is_dir():
        for p in log_dir.glob("*.json"):
            if p.stem < baseline:
                continue
            try:
                m = (json.loads(p.read_text(encoding="utf-8")).get("metrics") or {})
            except json.JSONDecodeError:
                continue
            net += int(m.get("income") or 0) - expense_sum(m)
    return base + net, burn


def runway_days(chiron: Path) -> int | None:
    now, burn = cash_now(chiron)
    if burn <= 0:
        return None
    return max(0, round(now / burn * 30))


def week_monday_of(d: date | None = None) -> date:
    d = d or rixin_today()
    return d - timedelta(days=d.weekday())


def _spent_by_envelope_range(chiron: Path, start: date, end: date) -> dict[str, int]:
    """统计 [start, end] 闭区间内按信封归类的支出。"""
    spent = {eid: 0 for eid in ENVELOPE_IDS}
    for n in range((end - start).days + 1):
        ds = (start + timedelta(days=n)).isoformat()
        p = log_path(chiron, ds)
        if not p.is_file():
            continue
        try:
            m = (json.loads(p.read_text(encoding="utf-8")).get("metrics") or {})
        except json.JSONDecodeError:
            continue
        for row in normalize_expenses(m):
            cat = str(row.get("cat") or "")
            eid = EXPENSE_TO_ENVELOPE.get(cat, "other")
            spent[eid] = spent.get(eid, 0) + int(row.get("amount") or 0)
    return spent


def _income_in_range(chiron: Path, start: date, end: date) -> int:
    """统计 [start, end] 闭区间内日志收入合计（已到手）。"""
    total = 0
    for n in range((end - start).days + 1):
        ds = (start + timedelta(days=n)).isoformat()
        p = log_path(chiron, ds)
        if not p.is_file():
            continue
        try:
            m = (json.loads(p.read_text(encoding="utf-8")).get("metrics") or {})
        except json.JSONDecodeError:
            continue
        total += int(m.get("income") or 0)
    return total


def _normalize_week_allocated(raw: dict | None) -> dict[str, int]:
    """只保留现行信封；旧 rent/living 等键丢弃。"""
    src = raw if isinstance(raw, dict) else {}
    return {e: max(0, int(src.get(e) or 0)) for e in ENVELOPE_IDS}


def ai_month_spent(chiron: Path, day: date | None = None) -> dict:
    """自然月 AI 订阅/购买已花（日志 cat=ai）。"""
    d = day or rixin_today()
    start = date(d.year, d.month, 1)
    if d.month == 12:
        end = date(d.year, 12, 31)
    else:
        end = date(d.year, d.month + 1, 1) - timedelta(days=1)
    spent_map = _spent_by_envelope_range(chiron, start, end)
    amt = int(spent_map.get("ai") or 0)
    return {
        "month": f"{d.year:04d}-{d.month:02d}",
        "spent": amt,
        "line": f"本月 AI 已花 {amt}",
    }


def _week_envelope_row(ledger: dict, week_start: date) -> dict:
    env = ledger.setdefault("envelopes", {})
    weeks = env.setdefault("weeks", {})
    key = week_start.isoformat()
    row = weeks.get(key)
    if isinstance(row, dict):
        row["allocated"] = _normalize_week_allocated(row.get("allocated"))
        row["budget"] = max(0, int(row.get("budget") or 0))
        return row
    row = {"budget": 0, "allocated": {e: 0 for e in ENVELOPE_IDS}}
    weeks[key] = row
    return row


def update_envelopes(
    chiron: Path,
    allocated: dict | None,
    next_due: dict | None = None,
    *,
    week_start: date | str | None = None,
    budget: int | None = None,
) -> dict:
    """按周写入「能支配」预算与信封（含 AI订阅）；信封合计 ≤ 本周预算 ≤ 账面可支配。"""
    ledger = load_ledger(chiron)
    now_cash, _ = cash_now(chiron)
    if isinstance(week_start, str) and week_start:
        ws = date.fromisoformat(week_start)
    elif isinstance(week_start, date):
        ws = week_start
    else:
        ws = week_monday_of()
    ws = week_monday_of(ws)
    env = ledger.setdefault("envelopes", {})
    row = _week_envelope_row(ledger, ws)
    if budget is not None:
        b = max(0, int(budget))
        if b > now_cash:
            raise ValueError(f"本周能支配 {b} 超过账面可支配 {now_cash}；未到账的钱不能分")
        row["budget"] = b
    if allocated is not None:
        clean: dict[str, int] = {}
        total = 0
        for eid in ENVELOPE_IDS:
            v = max(0, int((allocated or {}).get(eid) or 0))
            clean[eid] = v
            total += v
        cap = int(row.get("budget") or 0)
        if cap <= 0 and total > 0:
            # 未设预算时，用信封合计当本周预算（仍受账面约束）
            if total > now_cash:
                raise ValueError(f"信封合计 {total} 超过账面可支配 {now_cash}")
            row["budget"] = total
            cap = total
        if total > cap:
            raise ValueError(f"信封合计 {total} 超过本周能支配 {cap}")
        row["allocated"] = clean
    env.setdefault("weeks", {})[ws.isoformat()] = row
    if next_due is not None:
        label = str(next_due.get("label") or "").strip()[:40]
        amount = max(0, int(next_due.get("amount") or 0))
        due_date = str(next_due.get("date") or "").strip()[:10] or None
        env["next_due"] = {"label": label, "amount": amount, "date": due_date}
    return save_ledger(chiron, ledger)


def envelope_view(chiron: Path, week_start: date | str | None = None) -> dict:
    """本周能支配 + 信封剩余（支出按自然周统计）+ 本月 AI 已花。

    口径：
    - 账面 cash_now = 基线 + 基线日起净流入（已含本周收入 − 支出）
    - 设定限额 budget_base = 管理页写入的「本周能支配」
    - 实际限额 budget = budget_base + 本周已记收入（进账抬高本周可花）
    """
    ledger = load_ledger(chiron)
    now_cash, burn = cash_now(chiron)
    if isinstance(week_start, str) and week_start:
        ws = week_monday_of(date.fromisoformat(week_start))
    elif isinstance(week_start, date):
        ws = week_monday_of(week_start)
    else:
        ws = week_monday_of()
    we = ws + timedelta(days=6)
    row = _week_envelope_row(ledger, ws)
    budget_base = max(0, int(row.get("budget") or 0))
    week_income = _income_in_range(chiron, ws, we)
    # 本周进账抬高实际限额；未设 base 时仅有收入也可花（进账当天就能用）
    budget = budget_base + week_income
    allocated = row.get("allocated") or {}
    spent = _spent_by_envelope_range(chiron, ws, we)
    envelopes = []
    allocated_sum = 0
    spent_sum = 0
    for eid in ENVELOPE_IDS:
        alloc = max(0, int(allocated.get(eid) or 0))
        allocated_sum += alloc
        use = int(spent.get(eid) or 0)
        spent_sum += use
        envelopes.append({
            "id": eid,
            "zh": ENVELOPE_ZH[eid],
            "allocated": alloc,
            "spent": use,
            "remaining": alloc - use,
        })
    week_left = budget - spent_sum if budget > 0 else None
    ai_m = ai_month_spent(chiron)
    # 跑道按「设定周限额」估，不被单周进账抬高显得虚胖
    runway_weeks = None
    runway_weeks_line = "先设本周能支配，才能估算还能撑几周"
    tone = "unset"  # unset | ok | warn | bad
    plan_burn = budget_base if budget_base > 0 else budget
    if plan_burn > 0:
        runway_weeks = max(0, int(now_cash // plan_burn))
        if runway_weeks <= 1:
            tone = "bad"
            runway_weeks_line = f"按每周 {plan_burn}，账面约还能撑 {runway_weeks} 周 — 很紧，先砍支出或推进账"
        elif runway_weeks <= 4:
            tone = "warn"
            runway_weeks_line = f"按每周 {plan_burn}，账面约还能撑 {runway_weeks} 周 — 注意控花"
        else:
            tone = "ok"
            runway_weeks_line = f"按每周 {plan_burn}，账面约还能撑 {runway_weeks} 周"
        inc_bit = f" · 含本周收入 +{week_income}" if week_income else ""
        line = (
            f"本周限额 {budget}（设定 {budget_base}{inc_bit}） · 已花 {spent_sum} · 剩 {week_left} · "
            f"还能撑 {runway_weeks} 周 · 账面 {now_cash} · {ai_m['line']}"
        )
    else:
        line = f"本周能支配未设 · 去管理页按周分配 · {ai_m['line']}"
        if week_income:
            line = (
                f"本周限额 {budget}（仅本周收入 +{week_income}） · 已花 {spent_sum} · "
                f"剩 {week_left} · 账面 {now_cash} · {ai_m['line']}"
            )
            tone = "ok" if (week_left or 0) >= 0 else "warn"
    return {
        "week_start": ws.isoformat(),
        "week_end": we.isoformat(),
        "cash_now": now_cash,
        "week_income": week_income,
        "budget_base": budget_base,
        "budget": budget,
        "spent_sum": spent_sum,
        "week_remaining": week_left,
        "monthly_burn": burn,
        "runway_days": runway_days(chiron),
        "runway_weeks": runway_weeks,
        "runway_weeks_line": runway_weeks_line,
        "tone": tone,
        "allocated_sum": allocated_sum,
        "unallocated": max(0, budget - allocated_sum) if budget else now_cash - allocated_sum,
        "envelopes": envelopes,
        "ai_month": ai_m,
        "line": line,
    }


# ---------------------------------------------------------------- 统计

def _iter_logs(chiron: Path, start: date, end: date):
    for n in range((end - start).days + 1):
        ds = (start + timedelta(days=n)).isoformat()
        p = log_path(chiron, ds)
        if p.is_file():
            try:
                yield ds, json.loads(p.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                continue


def streak_days(chiron: Path) -> int:
    """连续「有交代/全勤」（seal_ok）天数：含手动延后未超限的日子。"""
    today = rixin_today()
    cur = enrich_day(chiron, today.isoformat())
    anchor = today if cur.get("seal_ok") else today - timedelta(days=1)
    n = 0
    while True:
        ds = anchor.isoformat()
        day = enrich_day(chiron, ds)
        if day.get("in_plan") and day.get("seal_ok"):
            n += 1
            anchor -= timedelta(days=1)
        else:
            break
    return n


def stats_range(chiron: Path, start: date, end: date) -> dict:
    plan = load_plan(chiron)
    state_by_date: dict[str, dict] = {}
    for ds, log in _iter_logs(chiron, start, end):
        state_by_date[ds] = log
    by_track: dict[str, dict[str, int]] = {}
    total = done_n = 0
    for d in plan.get("days") or []:
        ds = d.get("date") or ""
        try:
            dd = date.fromisoformat(ds)
        except ValueError:
            continue
        if dd < start or dd > end:
            continue
        state = (state_by_date.get(ds) or {}).get("todos") or {}
        for t in d.get("todos") or []:
            track = t.get("track") or "other"
            by_track.setdefault(track, {"total": 0, "done": 0})
            by_track[track]["total"] += 1
            total += 1
            if (state.get(t["id"]) or {}).get("done"):
                by_track[track]["done"] += 1
                done_n += 1
    metrics_sum: dict[str, int] = {k: 0 for k in METRIC_FIELDS}
    days_logged = 0
    mood_low_streak = 0
    late_wake_streak = 0
    prev_mood_low = False
    prev_wake_late = False
    for ds, log in _iter_logs(chiron, start, end):
        m = log.get("metrics") or {}
        if m:
            days_logged += 1
        for k in METRIC_FIELDS:
            try:
                if k == "expense":
                    metrics_sum[k] += expense_sum(m)
                else:
                    metrics_sum[k] += int(m.get(k) or 0)
            except (TypeError, ValueError):
                continue
        mood = m.get("mood")
        wake = m.get("wake") or ""
        mood_low = isinstance(mood, int) and mood <= 2
        wake_late = bool(wake) and wake > "09:30"
        mood_low_streak = mood_low_streak + 1 if mood_low and prev_mood_low else (1 if mood_low else 0)
        late_wake_streak = late_wake_streak + 1 if wake_late and prev_wake_late else (1 if wake_late else 0)
        prev_mood_low, prev_wake_late = mood_low, wake_late
    now_cash, burn = cash_now(chiron)
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "todos": {"total": total, "done": done_n,
                  "rate": round(done_n / total, 3) if total else 0},
        "by_track": by_track,
        "metrics": metrics_sum,
        "days_logged": days_logged,
        "streak": streak_days(chiron),
        "cash": {"now": now_cash, "monthly_burn": burn, "runway_days": runway_days(chiron)},
        "envelopes": envelope_view(chiron),
        "alerts": {
            "mood_low_days": mood_low_streak,      # 连续心情 ≤2（≥2 天触发预警）
            "late_wake_days": late_wake_streak,    # 连续晚于 09:30 起（≥2 天触发预警）
        },
        "generated_at": _now(),
    }


def week_stats(chiron: Path, anchor: date | None = None) -> dict:
    if anchor is None:
        anchor = rixin_today()
    monday = anchor - timedelta(days=anchor.weekday())
    return stats_range(chiron, monday, monday + timedelta(days=6))


def month_stats(chiron: Path) -> dict:
    today = rixin_today()
    start = date(today.year, today.month, 1)
    end = (date(today.year + (today.month == 12), today.month % 12 + 1, 1)
           - timedelta(days=1))
    return stats_range(chiron, start, end)


def all_stats(chiron: Path) -> dict:
    plan = load_plan(chiron)
    days = plan.get("days") or []
    today = rixin_today()
    start = date.fromisoformat(days[0]["date"]) if days else today
    return stats_range(chiron, start, today)


# ---------------------------------------------------------------- 里程碑与触发器

def milestones(chiron: Path) -> dict:
    """扫描 plan 中带 milestone 的 todos，汇总各里程碑完成度；触发器返回静态定义 + 当前输入。"""
    plan = load_plan(chiron)
    logs: dict[str, dict] = {}
    log_dir = rixin_dir(chiron) / "log"
    if log_dir.is_dir():
        for p in log_dir.glob("*.json"):
            try:
                logs[p.stem] = json.loads(p.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                continue
    groups: dict[str, dict[str, Any]] = {}
    for d in plan.get("days") or []:
        ds = d.get("date") or ""
        state = (logs.get(ds) or {}).get("todos") or {}
        for t in d.get("todos") or []:
            ms = t.get("milestone")
            if not ms:
                continue
            g = groups.setdefault(ms, {"id": ms, "total": 0, "done": 0, "items": []})
            g["total"] += 1
            is_done = bool((state.get(t["id"]) or {}).get("done"))
            if is_done:
                g["done"] += 1
            g["items"].append({"date": ds, "title": t.get("title"), "done": is_done})
    MS_ZH = {
        "w1-admin": "W1 行政冲刺（律师方案锁定 / 社保卡 / 银行卡）",
        "w2-admin": "W2 行政收尾（公积金 / 失业转移 / 涉诉自查）",
        "gig-first": "接单首单（发小项目报价 → 定金）",
        "debt-first": "第一家停息挂账（T3 触发后）",
    }
    for ms, g in groups.items():
        g["title"] = MS_ZH.get(ms, ms)
        g["complete"] = g["total"] > 0 and g["done"] == g["total"]
    st = week_stats(chiron)
    triggers = [
        {"id": "T1", "condition": "连续 8 周无 offer", "action": "换城市评估（深圳 > 杭州，先拿 offer 再搬）"},
        {"id": "T2", "condition": "拿到海外远程美元 offer", "action": "留长沙（地理套利）"},
        {"id": "T3", "condition": "月收入稳定 >25k 且持续 3 个月", "action": "启动大额停息挂账"},
        {"id": "T4", "condition": "副业连续 6 月 >2 万 + 12 月储备 + 无失信 + 债务过半", "action": "才允许评估创业"},
    ]
    return {
        "milestones": sorted(groups.values(), key=lambda g: g["id"]),
        "triggers": triggers,
        "context": {"streak": st["streak"], "runway_days": st["cash"]["runway_days"],
                    "week_rate": st["todos"]["rate"]},
        "generated_at": _now(),
    }


# ---------------------------------------------------------------- 复盘规则引擎 v3（纯规则，无 LLM）

def _week_bounds(anchor: date | None = None) -> tuple[date, date, str]:
    if anchor is None:
        anchor = rixin_today()
    monday = anchor - timedelta(days=anchor.weekday())
    sunday = monday + timedelta(days=6)
    iso_year, iso_week, _ = monday.isocalendar()
    period = f"week-{iso_year}w{iso_week:02d}"
    return monday, sunday, period


def _review_state_path(chiron: Path, period: str) -> Path:
    return rixin_dir(chiron) / "reviews" / f"{period}.json"


def load_review_state(chiron: Path, period: str) -> dict:
    p = _review_state_path(chiron, period)
    if not p.is_file():
        return {
            "period": period,
            "self": {"progress": "", "blocker": "", "next": ""},
            "applied": [],
            "draft_path": "",
            "updated_at": "",
        }
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        data = {}
    data.setdefault("period", period)
    data.setdefault("self", {"progress": "", "blocker": "", "next": ""})
    data.setdefault("applied", [])
    data.setdefault("draft_path", "")
    return data


def save_review_state(chiron: Path, period: str, data: dict) -> dict:
    reviews = rixin_dir(chiron) / "reviews"
    reviews.mkdir(parents=True, exist_ok=True)
    data = {**data, "period": period, "updated_at": _now()}
    path = _review_state_path(chiron, period)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


def _median_hhmm(times: list[str]) -> str | None:
    mins: list[int] = []
    for t in times:
        t = str(t or "").strip()[:5]
        if len(t) == 5 and t[2] == ":":
            try:
                mins.append(int(t[:2]) * 60 + int(t[3:5]))
            except ValueError:
                continue
    if not mins:
        return None
    mins.sort()
    m = mins[len(mins) // 2]
    return f"{m // 60:02d}:{m % 60:02d}"


def _round_hhmm_down_30(hhmm: str) -> str:
    h, m = map(int, hhmm.split(":"))
    total = h * 60 + m
    total = (total // 30) * 30
    return f"{total // 60:02d}:{total % 60:02d}"


def _delta_row(label: str, key: str, cur: float, prev: float, unit: str = "") -> dict:
    try:
        c, p = float(cur or 0), float(prev or 0)
    except (TypeError, ValueError):
        c, p = 0.0, 0.0
    d = c - p
    if abs(d) < 1e-9:
        arrow = "→"
    elif d > 0:
        arrow = "↑"
    else:
        arrow = "↓"
    return {
        "key": key,
        "label": label,
        "cur": c,
        "prev": p,
        "delta": d,
        "arrow": arrow,
        "unit": unit,
        "text": f"{label} {c:g}{unit}（上周 {p:g}{unit} {arrow}{abs(d):g}{unit}）",
    }


def _week_behavior(chiron: Path, monday: date, sunday: date) -> dict:
    seal_perfect = seal_accounted = seal_blank = in_plan_n = 0
    wake_hit_n = wake_miss_n = wake_none = 0
    wake_actuals: list[str] = []
    wake_target = WAKE_TARGET_DEFAULT
    deferred_titles: dict[str, int] = {}
    deferred_total = 0
    apply_days = 0
    for n in range((sunday - monday).days + 1):
        ds = (monday + timedelta(days=n)).isoformat()
        day = enrich_day(chiron, ds)
        if not day.get("in_plan"):
            continue
        in_plan_n += 1
        kind = day.get("seal_kind")
        if kind == "perfect":
            seal_perfect += 1
        elif kind == "accounted":
            seal_accounted += 1
        else:
            seal_blank += 1
        if int((day.get("metrics") or {}).get("apply") or 0) > 0:
            apply_days += 1
        for t in day.get("todos") or []:
            if t.get("is_wake"):
                wake_target = t.get("wake_target") or wake_target
                if t.get("done"):
                    if t.get("wake_hit"):
                        wake_hit_n += 1
                    else:
                        wake_miss_n += 1
                    actual = t.get("wake_actual") or (day.get("metrics") or {}).get("wake")
                    if actual:
                        wake_actuals.append(str(actual)[:5])
                else:
                    wake_none += 1
            if t.get("deferred"):
                deferred_total += 1
                title = str(t.get("title") or t.get("id") or "?")
                # 去掉「昨日延后 · 」前缀归并
                if title.startswith("昨日延后 · "):
                    title = title[len("昨日延后 · "):]
                deferred_titles[title] = deferred_titles.get(title, 0) + 1
    return {
        "in_plan_n": in_plan_n,
        "seal_perfect": seal_perfect,
        "seal_accounted": seal_accounted,
        "seal_blank": seal_blank,
        "wake_hit_n": wake_hit_n,
        "wake_miss_n": wake_miss_n,
        "wake_none": wake_none,
        "wake_actuals": wake_actuals,
        "wake_median": _median_hhmm(wake_actuals),
        "wake_target": wake_target,
        "deferred_total": deferred_total,
        "deferred_titles": deferred_titles,
        "apply_days": apply_days,
    }


def build_review_questions(prev: dict, beh: dict, st: dict) -> list[dict]:
    """最多 3 条「必须当面回答」的规则题。"""
    qs: list[dict] = []
    m = st.get("metrics") or {}
    alerts = st.get("alerts") or {}
    med = beh.get("wake_median")
    tgt = beh.get("wake_target") or WAKE_TARGET_DEFAULT

    def add(qid: str, text: str, severity: str = "warn") -> None:
        if len(qs) >= 3:
            return
        if any(q["id"] == qid for q in qs):
            return
        qs.append({"id": qid, "text": text, "severity": severity})

    if beh.get("wake_miss_n", 0) >= 2 or (med and med > tgt):
        add(
            "wake",
            f"起床：目标 {tgt}，本周中位实际 {med or '—'}（未达标 {beh.get('wake_miss_n', 0)} 天）"
            "——要不要把锚点挪到更现实的时间？",
            "warn",
        )
    if int(m.get("apply") or 0) == 0 and beh.get("in_plan_n", 0) >= 3:
        add(
            "apply0",
            "本周投递为 0——是渠道空了，还是优先项被行政/身体挤掉？下周最小投递数订多少？",
            "crit",
        )
    else:
        prev_apply = int((prev.get("metrics") or {}).get("apply") or 0)
        cur_apply = int(m.get("apply") or 0)
        if prev_apply >= 2 and cur_apply < prev_apply * 0.5:
            add(
                "apply_drop",
                f"投递环比腰斩（本周 {cur_apply} ← 上周 {prev_apply}）——要不要改渠道或日配额？",
                "warn",
            )
    if beh.get("seal_blank", 0) >= 3:
        add(
            "seal_blank",
            f"本周空白日 {beh['seal_blank']}（未落印）——哪几天是真忙，哪几天是逃避？",
            "warn",
        )
    if beh.get("deferred_total", 0) >= 3:
        tops = sorted(
            (beh.get("deferred_titles") or {}).items(),
            key=lambda kv: -kv[1],
        )[:2]
        tip = "、".join(t for t, _ in tops) if tops else "多项"
        add(
            "defer",
            f"本周延后 {beh['deferred_total']} 次（高频：{tip}）"
            "——下周从日清单拿掉/降频，还是砍别的保护它？",
            "warn",
        )
    if alerts.get("mood_low_days", 0) >= 2:
        add(
            "mood",
            f"连续低心情 {alerts['mood_low_days']} 天——身体/求职压力哪个更大？要不要减强度一天？",
            "crit",
        )
    if alerts.get("late_wake_days", 0) >= 2 and not any(q["id"] == "wake" for q in qs):
        add(
            "late_wake",
            f"连续晚起预警 {alerts['late_wake_days']} 天——先保锚点还是先保产能？",
            "warn",
        )
    if len(qs) < 3:
        add("road", "这周离「道路」（现金流 / 身体 / 认知）更近还是更远？一句话。", "info")
    return qs[:3]


def build_review_proposals(beh: dict, applied: list[str], betel: int = 0) -> list[dict]:
    """可勾选提案；应用前必须人 ACK。"""
    props: list[dict] = []
    applied_set = set(applied or [])
    tgt = beh.get("wake_target") or WAKE_TARGET_DEFAULT
    med = beh.get("wake_median")
    if med and med > tgt and beh.get("wake_miss_n", 0) + (1 if med > tgt else 0) >= 2:
        new_t = _round_hhmm_down_30(med)
        # 至少比目标晚 30min 才提案；且不超过中位
        if new_t > tgt:
            pid = f"wake_shift:{new_t}"
            props.append({
                "id": pid,
                "kind": "wake_shift",
                "title": f"起床锚点 {tgt} → {new_t}",
                "detail": f"本周实际中位 {med}；勾选后改写今日起 plan.yaml 中未来「起床锚点」时刻（生成器下次全量编译仍可能覆盖，以 plan 为准）。",
                "payload": {"from": tgt, "to": new_t},
                "applied": pid in applied_set,
            })
    for title, cnt in sorted((beh.get("deferred_titles") or {}).items(), key=lambda kv: -kv[1]):
        if cnt < 1:
            continue
        # 延后 ≥1 且（连延或本周重复）才提案；同一 title 最多一条
        if cnt >= 2 or beh.get("deferred_total", 0) >= 2:
            slug = title[:40]
            pid = f"defer_note:{slug}"
            props.append({
                "id": pid,
                "kind": "defer_note",
                "title": f"降频标注：{slug}",
                "detail": f"本周延后 {cnt} 次。勾选后给未来 14 天同名 TODO 的 notes 加上「复盘降频」提示（不删除任务）。",
                "payload": {"title": title, "count": cnt},
                "applied": pid in applied_set,
            })
        if len([p for p in props if p["kind"] == "defer_note"]) >= 2:
            break
    if betel >= 50:
        pid = "betel_cap"
        props.append({
            "id": pid,
            "kind": "betel_cap",
            "title": f"槟榔烟本周 −{betel}：下周日记提醒",
            "detail": "勾选后写入复盘 sidecar 提醒（不改 plan）；下周草稿会置顶询问是否设上限。",
            "payload": {"week_amount": betel},
            "applied": pid in applied_set,
        })
    return props


def get_week_review(chiron: Path, anchor: date | None = None) -> dict:
    """结构化周复盘：环比、必答题、提案、自评 sidecar（不强制写 md）。"""
    monday, sunday, period = _week_bounds(anchor)
    prev_monday = monday - timedelta(days=7)
    prev_sunday = monday - timedelta(days=1)
    st = stats_range(chiron, monday, sunday)
    prev = stats_range(chiron, prev_monday, prev_sunday)
    beh = _week_behavior(chiron, monday, sunday)
    prev_beh = _week_behavior(chiron, prev_monday, prev_sunday)
    state = load_review_state(chiron, period)

    # 槟榔烟周合计
    betel = 0
    for ds, log in _iter_logs(chiron, monday, sunday):
        for item in normalize_expenses(log.get("metrics") or {}):
            if item.get("cat") == "betel_smoke":
                betel += int(item.get("amount") or 0)

    m, pm = st.get("metrics") or {}, prev.get("metrics") or {}
    wow = [
        _delta_row("完成率", "rate", round((st.get("todos") or {}).get("rate", 0) * 100),
                   round((prev.get("todos") or {}).get("rate", 0) * 100), "%"),
        _delta_row("投递", "apply", m.get("apply", 0), pm.get("apply", 0)),
        _delta_row("触达", "outreach", m.get("outreach", 0), pm.get("outreach", 0)),
        _delta_row("学习", "learn_min", m.get("learn_min", 0), pm.get("learn_min", 0), "min"),
        _delta_row("运动", "fitness_min", m.get("fitness_min", 0), pm.get("fitness_min", 0), "min"),
        _delta_row("花费", "expense", m.get("expense", 0), pm.get("expense", 0)),
        _delta_row("全勤日", "seal_perfect", beh["seal_perfect"], prev_beh["seal_perfect"]),
        _delta_row("有交代日", "seal_accounted", beh["seal_accounted"], prev_beh["seal_accounted"]),
    ]
    questions = build_review_questions(prev, beh, st)
    if betel >= 50 and len(questions) < 3 and not any(q["id"] == "betel" for q in questions):
        questions.append({
            "id": "betel",
            "text": f"槟榔烟本周 −{betel}——下周要不要设硬上限？",
            "severity": "warn",
        })
        questions = questions[:3]
    # 上周勾过槟榔上限 → 本周必问有没有守住
    prev_period = f"week-{prev_monday.isocalendar()[0]}w{prev_monday.isocalendar()[1]:02d}"
    prev_state = load_review_state(chiron, prev_period)
    if (prev_state.get("flags") or {}).get("betel_cap") and len(questions) < 3:
        if not any(q["id"] == "betel" for q in questions):
            questions.insert(0, {
                "id": "betel_check",
                "text": f"上周设了槟榔烟提醒；本周实际 −{betel}——守住了吗？",
                "severity": "warn",
            })
            questions = questions[:3]
    proposals = build_review_proposals(beh, state.get("applied") or [], betel=betel)

    return {
        "period": period,
        "monday": monday.isoformat(),
        "sunday": sunday.isoformat(),
        "stats": st,
        "prev_stats": {
            "start": prev["start"],
            "end": prev["end"],
            "todos": prev["todos"],
            "metrics": prev["metrics"],
        },
        "behavior": beh,
        "wow": wow,
        "questions": questions,
        "proposals": proposals,
        "self": state.get("self") or {"progress": "", "blocker": "", "next": ""},
        "applied": state.get("applied") or [],
        "draft_path": state.get("draft_path") or "",
        "betel": betel,
        "generated_at": _now(),
    }


def save_review_self(
    chiron: Path,
    anchor: date | None,
    progress: str,
    blocker: str,
    next_adj: str,
) -> dict:
    monday, _, period = _week_bounds(anchor)
    state = load_review_state(chiron, period)
    state["self"] = {
        "progress": str(progress or "")[:800],
        "blocker": str(blocker or "")[:800],
        "next": str(next_adj or "")[:800],
    }
    save_review_state(chiron, period, state)
    # 同步最新 md 里的三段自评（若有 draft_path）
    _sync_self_into_latest_draft(chiron, period, state["self"])
    return get_week_review(chiron, monday)


def _sync_self_into_latest_draft(chiron: Path, period: str, self_fields: dict) -> None:
    reviews = rixin_dir(chiron) / "reviews"
    if not reviews.is_dir():
        return
    cands = sorted(reviews.glob(f"{period}-*.md"), reverse=True)
    if not cands:
        return
    path = cands[0]
    text = path.read_text(encoding="utf-8")
    block = (
        "## 三段自评（手写）\n\n"
        f"- 本周最大进展：{self_fields.get('progress') or ''}\n"
        f"- 卡点：{self_fields.get('blocker') or ''}\n"
        f"- 下周调整（plan.yaml 强度 / 投递策略 / 作息）：{self_fields.get('next') or ''}\n"
    )
    import re
    if "## 三段自评" in text:
        text = re.sub(
            r"## 三段自评（手写）\n\n.*?\Z",
            block.rstrip() + "\n",
            text,
            count=1,
            flags=re.S,
        )
    else:
        text = text.rstrip() + "\n\n" + block
    path.write_text(text, encoding="utf-8")


def apply_wake_target_to_plan(chiron: Path, new_target: str, from_date: str | None = None) -> int:
    """外科改写 plan.yaml 中 from_date 起的起床锚点时刻。返回改写条数。"""
    import re
    plan_path = rixin_dir(chiron) / "plan.yaml"
    if not plan_path.is_file():
        raise ValueError("找不到 plan.yaml")
    start = from_date or rixin_today().isoformat()
    text = plan_path.read_text(encoding="utf-8")
    parts = re.split(r"(?m)^(\s*- date:\s*)(\d{4}-\d{2}-\d{2})", text)
    # parts: [pre, prefix, date, body, prefix, date, body, ...]
    if len(parts) < 4:
        raise ValueError("plan.yaml 无法按日期切分")
    out = [parts[0]]
    changed = 0
    i = 1
    while i + 2 < len(parts):
        prefix, ds, body = parts[i], parts[i + 1], parts[i + 2]
        if ds >= start and "起床锚点" in body:
            new_body, n = re.subn(
                r"(起床锚点\s+)\d{1,2}:\d{2}",
                rf"\g<1>{new_target}",
                body,
                count=3,
            )
            if n:
                changed += n
                body = new_body
        out.append(prefix + ds + body)
        i += 3
    if i < len(parts):
        out.extend(parts[i:])
    if changed:
        plan_path.write_text("".join(out), encoding="utf-8")
    return changed


def apply_defer_note_to_plan(chiron: Path, title: str, from_date: str | None = None, days: int = 14) -> int:
    """未来 days 天内标题匹配的 TODO：在 title 行后确保有「复盘降频」notes。"""
    import re
    plan_path = rixin_dir(chiron) / "plan.yaml"
    if not plan_path.is_file():
        raise ValueError("找不到 plan.yaml")
    start = date.fromisoformat(from_date or rixin_today().isoformat())
    end = start + timedelta(days=days)
    needle = title.strip()
    if needle.startswith("昨日延后 · "):
        needle = needle[len("昨日延后 · "):]
    if not needle:
        return 0
    text = plan_path.read_text(encoding="utf-8")
    parts = re.split(r"(?m)^(\s*- date:\s*)(\d{4}-\d{2}-\d{2})", text)
    out = [parts[0]]
    changed = 0
    marker = "【复盘降频】可跳过若无刚需"
    i = 1
    while i + 2 < len(parts):
        prefix, ds, body = parts[i], parts[i + 1], parts[i + 2]
        try:
            d0 = date.fromisoformat(ds)
        except ValueError:
            out.append(prefix + ds + body)
            i += 3
            continue
        if start <= d0 <= end and needle in body and marker not in body:
            lines = body.splitlines(keepends=True)
            new_lines: list[str] = []
            j = 0
            while j < len(lines):
                line = lines[j]
                new_lines.append(line)
                if "title:" in line and needle in line:
                    # 向后看是否已有 notes（同 todo 块内）
                    k = j + 1
                    has_notes = False
                    while k < len(lines) and not re.match(r"^\s*- id:", lines[k]):
                        if re.match(r"^\s+notes:", lines[k]):
                            has_notes = True
                            if marker not in lines[k]:
                                raw = lines[k].rstrip("\n")
                                # 剥引号追加
                                m = re.match(r"^(\s+notes:\s*)(.*)$", raw)
                                if m:
                                    val = m.group(2).strip().strip("\"'")
                                    new_val = f"{val}；{marker}" if val else marker
                                    lines[k] = f'{m.group(1)}"{new_val}"\n'
                                    changed += 1
                            break
                        if re.match(r"^\s*- date:", lines[k]):
                            break
                        k += 1
                    if not has_notes:
                        indent = re.match(r"^(\s*)", line)
                        sp = (indent.group(1) if indent else "        ") + "  "
                        # title 通常 8 空格，notes 同级
                        sp = "        "
                        new_lines.append(f'{sp}notes: "{marker}"\n')
                        changed += 1
                j += 1
            body = "".join(new_lines)
        out.append(prefix + ds + body)
        i += 3
    if i < len(parts):
        out.extend(parts[i:])
    if changed:
        plan_path.write_text("".join(out), encoding="utf-8")
    return changed


def apply_review_proposals(chiron: Path, anchor: date | None, proposal_ids: list[str]) -> dict:
    monday, _, period = _week_bounds(anchor)
    review = get_week_review(chiron, monday)
    by_id = {p["id"]: p for p in review.get("proposals") or []}
    state = load_review_state(chiron, period)
    applied = list(state.get("applied") or [])
    results = []
    for pid in proposal_ids or []:
        prop = by_id.get(pid)
        if not prop:
            results.append({"id": pid, "ok": False, "error": "找不到该提案"})
            continue
        if pid in applied:
            results.append({"id": pid, "ok": True, "skipped": True, "detail": "已应用过"})
            continue
        kind = prop.get("kind")
        payload = prop.get("payload") or {}
        try:
            if kind == "wake_shift":
                n = apply_wake_target_to_plan(chiron, str(payload.get("to")), rixin_today().isoformat())
                results.append({"id": pid, "ok": True, "changed": n})
            elif kind == "defer_note":
                n = apply_defer_note_to_plan(chiron, str(payload.get("title") or ""))
                results.append({"id": pid, "ok": True, "changed": n})
            elif kind == "betel_cap":
                state.setdefault("flags", {})["betel_cap"] = payload.get("week_amount")
                results.append({"id": pid, "ok": True, "changed": 1})
            else:
                results.append({"id": pid, "ok": False, "error": f"未知 kind {kind}"})
                continue
            applied.append(pid)
        except (ValueError, OSError) as exc:
            results.append({"id": pid, "ok": False, "error": str(exc)})
    state["applied"] = applied
    save_review_state(chiron, period, state)
    out = get_week_review(chiron, monday)
    out["apply_results"] = results
    return out


# ---------------------------------------------------------------- 周复盘草稿

def write_review_draft(chiron: Path, anchor: date | None = None) -> dict:
    if anchor is None:
        anchor = rixin_today()
    monday, sunday, period = _week_bounds(anchor)
    review = get_week_review(chiron, monday)
    st = review["stats"]
    beh = review["behavior"]
    reviews = rixin_dir(chiron) / "reviews"
    reviews.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(TZ).strftime("%H%M")
    path = reviews / f"{period}-{stamp}.md"
    iso_year, iso_week, _ = monday.isocalendar()
    self_f = review.get("self") or {}

    seal_perfect = beh["seal_perfect"]
    seal_accounted = beh["seal_accounted"]
    seal_blank = beh["seal_blank"]
    wake_hit_n = beh["wake_hit_n"]
    wake_miss_n = beh["wake_miss_n"]
    wake_none = beh["wake_none"]
    wake_actuals = beh["wake_actuals"]

    lines = [
        f"# 周复盘草稿 · {iso_year} 第 {iso_week} 周",
        "",
        f"> 生成于 {st['generated_at']} · **草稿**。区间 {st['start']} → {st['end']}",
        "",
        "## 必答题（最多 3）",
        "",
    ]
    for q in review.get("questions") or []:
        lines.append(f"- [{'CRIT' if q.get('severity')=='crit' else 'WARN' if q.get('severity')=='warn' else 'INFO'}] {q['text']}")
    if not review.get("questions"):
        lines.append("- （本周无触发必答题）")
    lines += ["", "## 相对上周", ""]
    for row in review.get("wow") or []:
        lines.append(f"- {row['text']}")
    lines += ["", "## 可勾选提案（须在周历确认后才改 plan）", ""]
    props = review.get("proposals") or []
    if props:
        for p in props:
            mark = "已应用" if p.get("applied") else "待确认"
            lines.append(f"- [{mark}] {p['title']} — {p.get('detail') or ''}")
    else:
        lines.append("- （本周无规则提案）")
    lines += [
        "",
        "## 数据汇总",
        "",
        f"- 计划完成：{st['todos']['done']}/{st['todos']['total']}（{int(st['todos']['rate'] * 100)}%）",
        f"- 落印：全勤 {seal_perfect} 日 · 有交代 {seal_accounted} 日 · 空白 {seal_blank} 日"
        f"（连续 {st.get('streak') or 0} 天含有交代）",
        f"- 起床：达标 {wake_hit_n} · 已记未达标 {wake_miss_n} · 未处理 {wake_none}"
        + (f" · 实际 {', '.join(wake_actuals)}" if wake_actuals else "")
        + (f" · 中位 {beh.get('wake_median')}" if beh.get("wake_median") else ""),
    ]
    for track in TRACKS:
        v = (st.get("by_track") or {}).get(track)
        if v and v["total"]:
            lines.append(f"  - {TRACK_ZH[track]}：{v['done']}/{v['total']}")
    m = st["metrics"]
    # 饮食统计：扫本周 log
    diet_ok = diet_over = diet_out = 0
    diet_notes: list[str] = []
    diet_out_streak = 0
    prev_out = False
    for n in range(7):
        ds = (monday + timedelta(days=n)).isoformat()
        dm = (load_log(chiron, ds).get("metrics") or {})
        stt = dm.get("diet_status")
        if stt == "ok":
            diet_ok += 1
            prev_out = False
        elif stt == "over":
            diet_over += 1
            prev_out = False
        elif stt == "out":
            diet_out += 1
            diet_out_streak = diet_out_streak + 1 if prev_out else 1
            prev_out = True
        else:
            prev_out = False
        if stt in ("over", "out") and dm.get("diet_note"):
            diet_notes.append(f"- {ds}：{'⚠️' if stt == 'over' else '❌'} {dm['diet_note']}")
    diet_logged = diet_ok + diet_over + diet_out
    diet_rate = round(diet_ok / diet_logged * 100) if diet_logged else 0
    lines += [
        "",
        "## 指标",
        "",
        f"- 漏斗：投递 {m['apply']} · 人脉触达 {m['outreach']} · 面试 {m['interview']} · 复盘 {m['retro']}",
        f"- 投入：学习 {m['learn_min']}min · 口语 {m['speaking_min']}min · 运动 {m['fitness_min']}min",
        f"- 收支：+{m['income']} / −{m['expense']}（约数）",
        f"- 现金跑道：{st['cash']['runway_days']} 天（现存 ≈{st['cash']['now']}）",
        f"- 预警：连续心情≤2 计 {st['alerts']['mood_low_days']} 天 · 连续晚起 {st['alerts']['late_wake_days']} 天",
        "",
        "## 饮食",
        "",
        f"- 执行：✅ {diet_ok} 天 · ⚠️ {diet_over} 天 · ❌ {diet_out} 天"
        + (f"（执行率 {diet_rate}%）" if diet_logged else "（本周未记录）"),
    ]
    if diet_out_streak >= 2:
        lines.append(f"- ⚠️ 连续外食/暴食 {diet_out_streak} 天——检查是否压力性进食")
    if diet_notes:
        lines.append("- 偏离记录：")
        lines.extend(diet_notes)

    # —— 花费复盘（多笔明细汇总）——
    by_cat: dict[str, int] = {}
    exp_lines: list[str] = []
    week_exp = 0
    week_inc = 0
    betel = 0
    for n in range(7):
        ds = (monday + timedelta(days=n)).isoformat()
        dm = load_log(chiron, ds).get("metrics") or {}
        week_inc += int(dm.get("income") or 0)
        for item in normalize_expenses(dm):
            amt = int(item.get("amount") or 0)
            cat = str(item.get("cat") or "other") or "other"
            if cat not in EXPENSE_CATS:
                cat = EXPENSE_TO_ENVELOPE.get(cat, "other")
            week_exp += amt
            by_cat[cat] = by_cat.get(cat, 0) + amt
            if cat == "betel_smoke":
                betel += amt
            zh = EXPENSE_CAT_ZH.get(cat, cat)
            note = (item.get("note") or "").strip()
            bit = f"{zh} −{amt}" + (f"（{note}）" if note else "")
            exp_lines.append(f"- {ds}：{bit}")
    lines += [
        "",
        "## 花费复盘",
        "",
        f"- 本周合计：花费 −{week_exp} · 收入 +{week_inc} · 净 "
        f"{'+' if week_inc - week_exp >= 0 else ''}{week_inc - week_exp}",
    ]
    if by_cat:
        parts = [
            f"{EXPENSE_CAT_ZH.get(k, k)} {v}"
            for k, v in sorted(by_cat.items(), key=lambda kv: -kv[1])
        ]
        lines.append("- 分类：" + " · ".join(parts))
    else:
        lines.append("- 分类：（本周未记花费明细）")
    if betel:
        lines.append(f"- ⚠️ 槟榔烟 −{betel}——要不要给下周设上限？")
    if week_exp and st["cash"].get("monthly_burn"):
        burn = int(st["cash"]["monthly_burn"] or 0)
        if burn > 0:
            pace = round(week_exp * 30 / 7)
            lines.append(f"- 节奏：本周花费外推月约 {pace}（对照月 burn {burn}）")
    if exp_lines:
        lines.append("- 明细：")
        lines.extend(exp_lines[:21])
        if len(exp_lines) > 21:
            lines.append(f"- …另有 {len(exp_lines) - 21} 笔")
    lines += [
        "- 自评：哪一类最能砍？住房/餐饮是否在跑道内？",
        "",
        "## 日记摘录",
        "",
    ]
    week_notes: list[tuple[str, str, bool]] = []
    leisure_rows: list[str] = []
    for n in range(7):
        ds = (monday + timedelta(days=n)).isoformat()
        lg = load_log(chiron, ds)
        note = (lg.get("note") or "").strip()
        if note:
            ms = bool(lg.get("note_milestone"))
            week_notes.append((ds, note, ms))
            mark = " · **重大节点**" if ms else ""
            lines.append(f"- {ds}{mark}：{note}")
        lv = lg.get("leisure") or {}
        dm = lg.get("metrics") or {}
        bits = []
        if lv.get("drama_title"):
            bits.append(f"剧《{lv['drama_title']}》" + (f"：{lv['drama_note']}" if lv.get("drama_note") else ""))
        if lv.get("game_title"):
            gm = dm.get("game_min")
            bits.append(f"游戏《{lv['game_title']}》" + (f" {gm}min" if gm else ""))
        if dm.get("drama_min") and not lv.get("drama_title"):
            bits.append(f"看剧 {dm['drama_min']}min")
        if dm.get("game_min") and not lv.get("game_title"):
            bits.append(f"游戏 {dm['game_min']}min")
        if bits:
            leisure_rows.append(f"- {ds}：{' · '.join(bits)}")
    if not week_notes:
        lines.append("- （本周无一句话）")
    lines += [
        "",
        "## 娱乐（可挂 film-catalog / game-catalog）",
        "",
    ]
    if leisure_rows:
        lines.extend(leisure_rows)
        lines += [
            "",
            "> 复盘动作：评价 unit **主挂 life**；剧名匹配则卫星挂 `film-catalog`；游戏匹配则卫星挂 `game-catalog`（未命中走 Deposit 提案）。",
        ]
    else:
        lines.append("- （本周未记剧/游戏）")

    # —— 人生描述对照（规则启发式；人审后才改基线）——
    lines += [
        "",
        "## 人生描述对照（提醒，不自动改库）",
        "",
    ]
    baseline_path = chiron / "private" / "chr_df44003788" / "unit.md"
    baseline_txt = ""
    if baseline_path.is_file():
        try:
            baseline_txt = baseline_path.read_text(encoding="utf-8")
        except OSError:
            baseline_txt = ""
    alerts = _life_narrative_alerts(week_notes, baseline_txt)
    if alerts:
        lines.extend(f"- ⚠️ {a}" for a in alerts)
    else:
        lines.append("- 未发现与基线明显冲突的规则信号（重大节点仍建议人审是否升格 event）。")
    for ds, note, ms in week_notes:
        if ms:
            lines.append(f"- 📌 {ds} 标为重大节点 → 考虑升格 `kind:event` 挂 `life.timeline`")

    lines += [
        "",
        "## 三段自评（手写）",
        "",
        f"- 本周最大进展：{self_f.get('progress') or ''}",
        f"- 卡点：{self_f.get('blocker') or ''}",
        f"- 下周调整（plan.yaml 强度 / 投递策略 / 作息）：{self_f.get('next') or ''}",
        "",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")
    rel = str(path.relative_to(chiron))
    state = load_review_state(chiron, period)
    state["draft_path"] = rel
    save_review_state(chiron, period, state)
    out = get_week_review(chiron, monday)
    out.update({
        "ok": True,
        "path": rel,
        "rate": st["todos"]["rate"],
        "life_alerts": alerts,
        "notes_count": len(week_notes),
        "leisure_days": len(leisure_rows),
    })
    return out


def _life_narrative_alerts(week_notes: list[tuple[str, str, bool]], baseline: str) -> list[str]:
    """廉价规则：日记措辞 vs 基线现状，产出冲突/更新提醒。"""
    if not week_notes:
        return []
    blob = " ".join(n for _, n, _ in week_notes)
    bl = baseline or ""
    out: list[str] = []
    hired = any(k in blob for k in ("入职", "已上班", "开始上班", "offer 已签", "已签 offer", "发了工资", "发薪"))
    baseline_zero = ("0 收入" in bl) or ("零收入" in bl) or ("第 7 月" in bl and "收入" in bl)
    if hired and baseline_zero:
        out.append("日记出现入职/发薪措辞，但基线仍写 0 收入——是否更新职业象限与时间轴？")
    if any(k in blob for k in ("分手", "结婚", "订婚", "复合")) and "关系" in bl:
        out.append("日记触及感情重大变化——检查关系象限是否需要新 event。")
    if any(k in blob for k in ("体检", "确诊", "手术", "住院")):
        out.append("日记含身体医疗节点——考虑更新身象限基线（private）。")
    if any(k in blob for k in ("还清", "解限高", "限高解除", "结案")) and "限高" in bl:
        out.append("日记提到限高/结案进展——与基线司法段落交叉核对。")
    return out
