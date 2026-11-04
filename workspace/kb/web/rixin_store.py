#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""日新 RIXIN store：plan / 每日日志 / 统计 / 台账（KB Runtime 兄弟模块，对齐 learn_store）。

数据全部落在 Chiron private/rixin/（git-crypt 加密）：
- plan.yaml          90 天计划（generate_rixin_plan.py 生成，YAML 子集语法复用 learn_store 解析器）
- log/YYYY-MM-DD.json 每日日志（todos 完成态 + 12 项指标 + 一句话日记）
- ledger.json        债务台账 + 现金基线（现金流与日志 income/expense 同源，不重复录入）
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
# 日收支类别（一天一笔；非常用走 note）
EXPENSE_CATS = {"food", "transit", "housing", "daily", "betel_smoke", "other_out"}
INCOME_CATS = {"job", "gig", "benefit", "other_in"}
EXPENSE_CAT_ZH = {
    "food": "餐饮", "transit": "交通", "housing": "住房",
    "daily": "日用", "betel_smoke": "槟榔烟", "other_out": "其他",
}
INCOME_CAT_ZH = {
    "job": "工资", "gig": "兼职", "benefit": "补助提取", "other_in": "其他",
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
                cat = "other_out"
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
            cat = "other_out"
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


def set_todo_done(chiron: Path, ds: str, todo_id: str, done: bool) -> dict:
    log = load_log(chiron, ds)
    todos = log.setdefault("todos", {})
    was_done = bool((todos.get(todo_id) or {}).get("done"))
    if done:
        todos[todo_id] = {"done": True, "at": _now()}
    else:
        todos.pop(todo_id, None)
    if done != was_done:
        plan = load_plan(chiron)
        day = plan_day(plan, ds)
        todo = next((t for t in (day or {}).get("todos") or [] if t.get("id") == todo_id), None)
        link = LINKED_METRIC.get((todo or {}).get("kind") or "")
        if link:
            key, mode = link
            amt = int((todo or {}).get("estimate_min") or 0) if mode == "estimate" else 1
            if amt > 0:
                metrics = log.setdefault("metrics", {})
                auto = log.setdefault("metrics_auto", {})
                delta = amt if done else -amt
                metrics[key] = max(0, int(metrics.get(key) or 0) + delta)
                auto[key] = max(0, int(auto.get(key) or 0) + delta)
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

def enrich_day(chiron: Path, ds: str) -> dict:
    """当日完整视图：plan todos + 完成态 + 节点标题（方案 C：课程已并入 plan）+ 指标。"""
    plan = load_plan(chiron)
    day = plan_day(plan, ds)
    log = load_log(chiron, ds)
    state = log.get("todos") or {}
    nodes = learn_store._node_index(chiron)
    todos = []
    for t in (day or {}).get("todos") or []:
        st = state.get(t["id"]) or {}
        item = {**t, "done": bool(st.get("done")), "done_at": st.get("at")}
        nid = t.get("node_id")
        if nid and nid in nodes:
            item["node_title"] = nodes[nid].get("title")
            item["node_blurb"] = nodes[nid].get("blurb")
            item.setdefault("graph_id", nodes[nid].get("graph_id"))
        todos.append(item)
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
        "in_plan": day is not None,
        "todos": todos,
        "done": done_n,
        "total": len(todos),
        "all_done": bool(todos) and done_n == len(todos),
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
    if anchor is None:
        anchor = date.today()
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
        "today": date.today().isoformat(),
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
    """连续「全部完成」天数：从今天（若已全完成）或昨天向前数。"""
    today = date.today()
    cur = enrich_day(chiron, today.isoformat())
    anchor = today if cur["all_done"] else today - timedelta(days=1)
    n = 0
    while True:
        ds = anchor.isoformat()
        day = enrich_day(chiron, ds)
        if day["in_plan"] and day["all_done"]:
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
        "alerts": {
            "mood_low_days": mood_low_streak,      # 连续心情 ≤2（≥2 天触发预警）
            "late_wake_days": late_wake_streak,    # 连续晚于 09:30 起（≥2 天触发预警）
        },
        "generated_at": _now(),
    }


def week_stats(chiron: Path, anchor: date | None = None) -> dict:
    if anchor is None:
        anchor = date.today()
    monday = anchor - timedelta(days=anchor.weekday())
    return stats_range(chiron, monday, monday + timedelta(days=6))


def month_stats(chiron: Path) -> dict:
    today = date.today()
    start = date(today.year, today.month, 1)
    end = (date(today.year + (today.month == 12), today.month % 12 + 1, 1)
           - timedelta(days=1))
    return stats_range(chiron, start, end)


def all_stats(chiron: Path) -> dict:
    plan = load_plan(chiron)
    days = plan.get("days") or []
    start = date.fromisoformat(days[0]["date"]) if days else date.today()
    return stats_range(chiron, start, date.today())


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


# ---------------------------------------------------------------- 周复盘草稿

def write_review_draft(chiron: Path, anchor: date | None = None) -> dict:
    if anchor is None:
        anchor = date.today()
    monday = anchor - timedelta(days=anchor.weekday())
    sunday = monday + timedelta(days=6)
    st = stats_range(chiron, monday, sunday)
    reviews = rixin_dir(chiron) / "reviews"
    reviews.mkdir(parents=True, exist_ok=True)
    iso_year, iso_week, _ = monday.isocalendar()
    period = f"week-{iso_year}w{iso_week:02d}"
    stamp = datetime.now(TZ).strftime("%H%M")
    path = reviews / f"{period}-{stamp}.md"

    lines = [
        f"# 周复盘草稿 · {iso_year} 第 {iso_week} 周",
        "",
        f"> 生成于 {st['generated_at']} · **草稿**。区间 {st['start']} → {st['end']}",
        "",
        "## 数据汇总",
        "",
        f"- 计划完成：{st['todos']['done']}/{st['todos']['total']}（{int(st['todos']['rate'] * 100)}%）",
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
            cat = str(item.get("cat") or "other_out") or "other_out"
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
        "- 本周最大进展：",
        "- 卡点：",
        "- 下周调整（plan.yaml 强度 / 投递策略 / 作息）：",
        "",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")
    return {
        "path": str(path.relative_to(chiron)),
        "period": period,
        "rate": st["todos"]["rate"],
        "generated_at": st["generated_at"],
        "life_alerts": alerts,
        "notes_count": len(week_notes),
        "leisure_days": len(leisure_rows),
    }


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
