#!/usr/bin/env python3
"""Chiron Web — Growth Chronicle UI + facet card navigation."""
from __future__ import annotations

import json
import os
import re
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

import rixin_store
import rixin_extra
import rixin_inbox
import rixin_manage
import rixin_calendar
import rixin_series

CHIRON = Path(
    os.environ.get("CHIRON_ROOT", os.environ.get("KB_ROOT", Path.home() / "Data/Chiron"))
).resolve()
STATIC = Path(__file__).resolve().parent / "static"
WEB_ROOT = Path(__file__).resolve().parent
REVIEW_AGENT = WEB_ROOT / "review_agent.mjs"
HOST = os.environ.get("KB_HOST", "0.0.0.0")
PORT = int(os.environ.get("KB_PORT", "9120"))
TOKEN = os.environ.get("KB_TOKEN", "").strip()
CODE = os.environ.get("KB_CODE", "").strip()
AUTH_ROOT = Path(os.environ.get("KB_AUTH_ROOT", Path.home() / ".hermes/workspace/kb")).resolve()
NODE_BIN = os.environ.get("NODE_BIN", "node")
if not CODE:
    cf = AUTH_ROOT / ".kb_code"
    if cf.is_file():
        CODE = cf.read_text(encoding="utf-8").strip()
if not TOKEN and CODE:
    TOKEN = CODE


def parse_meta(text: str) -> dict:
    data: dict = {
        "facets": {"projects": [], "stacks": [], "topics": [], "kinds": []},
        "timestamps": {},
        "body": {},
        "links": {},
        "review": {},
    }
    section = None
    list_target = None
    link_sub = None  # related | interviews | supersedes | source-dict mode
    source_mode = False
    for raw in text.splitlines():
        if not raw.strip() or raw.strip().startswith("#"):
            continue
        indent = len(raw) - len(raw.lstrip(" "))
        s = raw.strip()
        if indent == 0 and ":" in s:
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            section, list_target, link_sub, source_mode = None, None, None, False
            if k in ("facets", "links", "review", "timestamps", "body"):
                section = k
                data.setdefault(k, {})
            elif k == "revision":
                data[k] = int(v) if v else 1
            elif k == "quiz":
                data[k] = v.lower() in ("true", "yes", "1") if isinstance(v, str) else bool(v)
            else:
                data[k] = v
            continue
        if section == "facets" and indent == 2 and ":" in s:
            k, _v = s.split(":", 1)
            k = k.strip()
            data["facets"][k] = []
            list_target = data["facets"][k]
            link_sub, source_mode = None, False
            continue
        if section == "links" and indent == 2 and ":" in s:
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            list_target = None
            source_mode = False
            link_sub = k
            if k in ("related", "interviews", "supersedes"):
                data["links"][k] = [] if v in ("", "[]", "null") else [v]
                list_target = data["links"][k]
            elif k == "source":
                data["links"]["source"] = {}
                source_mode = True
            else:
                data["links"][k] = None if v in ("", "null") else v
            continue
        if section == "links" and source_mode and indent >= 4 and ":" in s:
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            data["links"].setdefault("source", {})[k] = None if v in ("", "null") else v
            continue
        if list_target is not None and s.startswith("- "):
            list_target.append(s[2:].strip().strip('"').strip("'"))
            continue
        if section in ("timestamps", "body", "review") and indent >= 2 and ":" in s:
            k, v = s.split(":", 1)
            k, v = k.strip(), v.strip().strip('"').strip("'")
            if v in ("", "null"):
                data.setdefault(section, {})[k] = None
            elif v == "[]":
                data.setdefault(section, {})[k] = []
            else:
                data.setdefault(section, {})[k] = v
            list_target = None
    return data


_BACKREF_CACHE: dict | None = None
_BACKREF_MTIME: float = 0.0


def _units_mtime() -> float:
    units = CHIRON / "units"
    if not units.is_dir():
        return 0.0
    try:
        return max((p.stat().st_mtime for p in units.glob("*/meta.yaml")), default=0.0)
    except OSError:
        return 0.0


def interview_backrefs() -> dict[str, list[dict]]:
    """Map knowledge-unit id → [{id, title}, ...] from interview links.related (+ explicit interviews)."""
    global _BACKREF_CACHE, _BACKREF_MTIME
    mt = _units_mtime()
    if _BACKREF_CACHE is not None and mt <= _BACKREF_MTIME:
        return _BACKREF_CACHE
    back: dict[str, list[dict]] = {}
    units_dir = CHIRON / "units"
    if not units_dir.is_dir():
        _BACKREF_CACHE, _BACKREF_MTIME = {}, mt
        return _BACKREF_CACHE
    for meta_path in units_dir.glob("*/meta.yaml"):
        try:
            meta = parse_meta(meta_path.read_text(encoding="utf-8"))
        except OSError:
            continue
        kinds = (meta.get("facets") or {}).get("kinds") or []
        if "interview" not in kinds and meta.get("quiz") is not True:
            continue
        uid = meta.get("id") or meta_path.parent.name
        title = meta.get("title") or uid
        related = (meta.get("links") or {}).get("related") or []
        if not isinstance(related, list):
            related = [related] if related else []
        for target in related:
            if not target or target == uid:
                continue
            back.setdefault(str(target), []).append({"id": uid, "title": title})
    # de-dupe preserve order
    for k, items in back.items():
        seen = set()
        out = []
        for it in items:
            if it["id"] in seen:
                continue
            seen.add(it["id"])
            out.append(it)
        back[k] = out
    _BACKREF_CACHE, _BACKREF_MTIME = back, mt
    return back


def unit_summaries(ids: list[str]) -> list[dict]:
    out = []
    for uid in ids:
        if not uid:
            continue
        meta_path = CHIRON / "units" / uid / "meta.yaml"
        if not meta_path.is_file():
            out.append({"id": uid, "title": uid})
            continue
        try:
            meta = parse_meta(meta_path.read_text(encoding="utf-8"))
        except OSError:
            out.append({"id": uid, "title": uid})
            continue
        out.append(
            {
                "id": meta.get("id") or uid,
                "title": meta.get("title") or uid,
                "kinds": ((meta.get("facets") or {}).get("kinds") or []),
            }
        )
    return out


def graph_parent_related(uid: str) -> list[dict]:
    """If unit is mounted on a graph node, include parent node's canonical mounts."""
    data = load_graphs()
    graphs = data.get("graphs") or {}
    out: list[dict] = []
    seen = {uid}
    for g in graphs.values():
        nodes = g.get("nodes") or {}
        parent_of: dict[str, str] = {}
        unit_nodes: list[str] = []
        for nid, n in nodes.items():
            for c in n.get("children") or []:
                parent_of[c] = nid
            for m in n.get("mounts") or []:
                if m.get("unit_id") == uid:
                    unit_nodes.append(nid)
        for nid in unit_nodes:
            parent = parent_of.get(nid)
            if not parent:
                continue
            pn = nodes.get(parent) or {}
            for m in pn.get("mounts") or []:
                mid = m.get("unit_id")
                if not mid or mid in seen:
                    continue
                seen.add(mid)
                title = mid
                # title from catalog if possible
                for item in unit_summaries([mid]):
                    title = item.get("title") or mid
                out.append({"id": mid, "title": title, "kinds": [], "hint": pn.get("title") or "父分册"})
    return out


def unit_payload(uid: str) -> dict | None:
    unit_dir = (CHIRON / "units" / uid).resolve()
    if not str(unit_dir).startswith(str(CHIRON / "units")) or not unit_dir.is_dir():
        return None
    meta_path = unit_dir / "meta.yaml"
    if not meta_path.is_file():
        return None
    meta = parse_meta(meta_path.read_text(encoding="utf-8"))
    rel = (meta.get("body") or {}).get("path") or "unit.md"
    body_path = (unit_dir / rel).resolve()
    body = ""
    if str(body_path).startswith(str(CHIRON)) and body_path.is_file():
        try:
            body = body_path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            body = ""
    history = []
    hp = unit_dir / "history.jsonl"
    if hp.is_file():
        for line in hp.read_text(encoding="utf-8").splitlines():
            if line.strip():
                try:
                    history.append(json.loads(line))
                except json.JSONDecodeError:
                    pass

    links = meta.get("links") or {}
    related_ids = links.get("related") or []
    if not isinstance(related_ids, list):
        related_ids = [related_ids] if related_ids else []
    explicit_iv = links.get("interviews") or []
    if not isinstance(explicit_iv, list):
        explicit_iv = [explicit_iv] if explicit_iv else []

    # related knowledge (non-interview)
    related_map: dict[str, dict] = {}
    for item in unit_summaries([str(x) for x in related_ids]):
        if "interview" in (item.get("kinds") or []):
            continue
        related_map[item["id"]] = {"id": item["id"], "title": item["title"], "kinds": item.get("kinds") or []}
    for item in graph_parent_related(uid):
        related_map.setdefault(
            item["id"],
            {"id": item["id"], "title": item["title"], "kinds": item.get("kinds") or [], "hint": item.get("hint")},
        )
    related_units = list(related_map.values())

    # related interviews: explicit + reverse backrefs
    iv_map: dict[str, dict] = {}
    for item in unit_summaries([str(x) for x in explicit_iv]):
        iv_map[item["id"]] = {"id": item["id"], "title": item["title"]}
    for item in interview_backrefs().get(uid, []):
        iv_map.setdefault(item["id"], item)
    related_interviews = list(iv_map.values())

    return {
        "id": meta.get("id") or uid,
        "title": meta.get("title"),
        "status": meta.get("status"),
        "sensitivity": meta.get("sensitivity"),
        "facets": meta.get("facets") or {},
        "timestamps": meta.get("timestamps") or {},
        "revision": meta.get("revision") or 1,
        "body": body,
        "history": history[-50:],
        "links": links,
        "quiz": meta.get("quiz") is True or str(meta.get("quiz")).lower() in ("true", "yes", "1"),
        "answerMode": meta.get("answerMode") or "text",
        "relatedUnits": related_units,
        "relatedInterviews": related_interviews,
    }


def load_index() -> dict:
    p = CHIRON / "index" / "catalog.json"
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"units": [], "count": 0}


def load_recent() -> dict:
    p = CHIRON / "index" / "recent.json"
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"items": []}


def load_by_facet() -> dict:
    p = CHIRON / "index" / "by-facet.json"
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {}


def load_taxonomy() -> dict:
    p = CHIRON / "index" / "taxonomy.json"
    if p.is_file():
        data = json.loads(p.read_text(encoding="utf-8"))
        return data.get("facets") or {}
    return {}


def load_graphs() -> dict:
    p = CHIRON / "index" / "graphs.json"
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"version": 1, "facet_bindings": {}, "graphs": {}, "list": []}


def load_search_index() -> dict:
    p = CHIRON / "index" / "search.json"
    if p.is_file():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"version": 1, "count": 0, "entries": []}


def search_entries(q: str, limit: int = 40) -> dict:
    """Unified search over units / graph nodes / graphs (ARCHITECTURE §5.2)."""
    q = (q or "").strip().lower()
    limit = max(1, min(int(limit or 40), 100))
    empty = {
        "q": q,
        "total": 0,
        "groups": {"unit": [], "node": [], "graph": []},
    }
    if len(q) < 1:
        return empty
    tokens = [t for t in re.split(r"\s+", q) if t]
    if not tokens:
        return empty
    scored: list[tuple[int, dict]] = []
    for e in load_search_index().get("entries") or []:
        hay = e.get("hay") or ""
        if not all(t in hay for t in tokens):
            continue
        title = (e.get("title") or "").lower()
        score = 0
        for t in tokens:
            if title == t:
                score += 50
            elif title.startswith(t):
                score += 30
            elif t in title:
                score += 20
            else:
                score += 5
        if e.get("type") == "graph":
            score += 3
        elif e.get("type") == "node":
            score += 2
        public = {
            "type": e.get("type"),
            "id": e.get("id"),
            "title": e.get("title"),
            "blurb": e.get("blurb") or "",
            "graph_id": e.get("graph_id"),
            "facets": e.get("facets") or {},
        }
        scored.append((score, public))
    scored.sort(key=lambda x: (-x[0], x[1].get("type") or "", x[1].get("title") or ""))
    groups: dict[str, list] = {"unit": [], "node": [], "graph": []}
    total = 0
    for score, item in scored:
        t = item.get("type") or "unit"
        if t not in groups:
            continue
        if len(groups[t]) >= limit:
            continue
        groups[t].append(item)
        total += 1
        if total >= limit * 3:
            break
    return {"q": q, "total": total, "groups": groups}


def facets_payload() -> dict:
    """Combined facet index + taxonomy blurbs for category cards."""
    return {"index": load_by_facet(), "taxonomy": load_taxonomy()}


INDEX_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
  <meta name="apple-mobile-web-app-capable" content="yes"/>
  <meta name="mobile-web-app-capable" content="yes"/>
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
  <meta name="apple-mobile-web-app-title" content="Chiron"/>
  <meta name="application-name" content="Chiron"/>
  <meta name="theme-color" content="#141810"/>
  <link rel="manifest" href="__BASE__/static/manifest.webmanifest"/>
  <link rel="icon" type="image/png" sizes="192x192" href="__BASE__/static/icon-192.png"/>
  <link rel="apple-touch-icon" href="__BASE__/static/icon-180.png?v=c1"/>
  <title>Chiron</title>
  <!-- 本地样式优先：手机经 Tailscale/中继时 Google Fonts 常超时，勿挡首屏 -->
  <link rel="stylesheet" href="__BASE__/static/vendor/github-dark.min.css"/>
  <link rel="stylesheet" href="__BASE__/static/app.css?v=m12"/>
  <link rel="stylesheet" href="__BASE__/static/rixin.css?v=m39"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Sora:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap" rel="stylesheet" media="print" onload="this.media='all'"/>
  <noscript><link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Sora:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap" rel="stylesheet"/></noscript>
</head>
<body>
  <div class="backdrop" id="backdrop" hidden aria-hidden="true"></div>
  <div class="shell" id="shell">
    <aside class="sidebar" id="sidebar" aria-label="维度与分类">
      <div class="sidebar-inner">
        <div class="sidebar-head">
          <div class="brand">
            <h1><button type="button" id="brand-btn" title="回到编年">Chiron</button></h1>
            <p class="tagline">成长编年 · 侧栏筛选</p>
          </div>
          <button type="button" class="icon-btn" id="btn-collapse" title="收起侧栏" aria-label="收起侧栏">«</button>
        </div>
        <div class="search-wrap">
          <input id="q" type="search" placeholder="搜索…" autocomplete="off"/>
        </div>
        <div id="browse-side">
          <div class="side-section">
            <h2>维度</h2>
            <nav class="dim-list" id="dim-nav"></nav>
          </div>
          <div class="side-section">
            <h2>已选筛选</h2>
            <div class="filters" id="filters"></div>
          </div>
          <div class="side-section">
            <h2>练习</h2>
            <button type="button" class="dim-btn" id="btn-practice">
              <strong>面试答题</strong>
              <span>算法 / iOS / AI · 分类练习</span>
            </button>
          </div>
          <div class="side-section">
            <h2>日新</h2>
            <button type="button" class="dim-btn" id="btn-rixin-today">
              <strong>今日</strong>
              <span>日课 · 打卡</span>
            </button>
            <button type="button" class="dim-btn" id="btn-rixin-week">
              <strong>管理</strong>
              <span>编排 · 用钱 · 周览</span>
            </button>
          </div>
          <div class="side-section">
            <h2>系统</h2>
            <button type="button" class="dim-btn" id="btn-settings">
              <strong>设置</strong>
              <span>外观与主题</span>
            </button>
          </div>
        </div>
        <div id="practice-side" class="hidden">
          <div class="side-section">
            <button type="button" class="dim-btn" id="btn-exit-practice">
              <strong>← 返回知识库</strong>
              <span>退出面试练习</span>
            </button>
          </div>
          <div class="side-section">
            <h2>进度</h2>
            <div class="quiz-progress">
              <div class="quiz-progress-meta">
                <span>已作答</span>
                <span id="quiz-progress-text">—</span>
              </div>
              <div class="quiz-progress-track"><div id="quiz-progress-bar" class="quiz-progress-fill"></div></div>
            </div>
          </div>
          <div class="side-section">
            <h2>分类筛选</h2>
            <p class="side-hint">可多选；不选则列表为空。随机出题在当前筛选内抽。</p>
            <div id="quiz-cats" class="quiz-cats"></div>
            <div class="quiz-filter-actions">
              <button type="button" class="quiz-mini" id="quiz-select-all">全选</button>
              <button type="button" class="quiz-mini" id="quiz-clear-cats">清空</button>
              <button type="button" class="quiz-mini" id="quiz-random">随机一题</button>
            </div>
          </div>
          <div class="side-section quiz-list-section">
            <h2>题库 <span id="quiz-count" class="muted">0</span></h2>
            <input id="quiz-search" type="search" placeholder="搜索题目标题…" autocomplete="off"/>
            <div class="quiz-list-tools">
              <label class="quiz-tool-check"><input type="checkbox" id="quiz-unanswered"/> 只看未答</label>
              <label class="quiz-tool-check"><input type="checkbox" id="quiz-starred"/> 只看重点</label>
            </div>
            <ul id="quiz-list" class="quiz-list"></ul>
          </div>
        </div>
      </div>
    </aside>
    <div class="main-col">
      <div class="main-toolbar">
        <div class="expand-rail">
          <button type="button" class="icon-btn menu-btn" id="btn-expand" title="打开菜单" aria-label="打开菜单">☰</button>
          <span class="hint">侧栏已收起 · 按 [ 切换</span>
        </div>
        <nav class="crumb" id="crumb"></nav>
      </div>
      <main id="main"><div class="empty">加载中…</div></main>
    </div>
  </div>
  <script>window.__CHIRON_BASE__ = "__BASE__";</script>
  <!-- mermaid(~2.5MB)/highlight 按需加载：手机 Tailscale 中继时首屏不再卡十几秒 -->
  <script src="__BASE__/static/mindmap-radial.js"></script>
  <script src="__BASE__/static/practice.js?v=m2"></script>
  <script src="__BASE__/static/rixin-share.js?v=m8"></script>
  <script src="__BASE__/static/rixin.js?v=m39"></script>
  <script src="__BASE__/static/app.js?v=m12"></script>
</body>
</html>
"""



class Handler(BaseHTTPRequestHandler):
    code_prefix = ""

    def log_message(self, fmt: str, *args) -> None:
        print(f"[chiron] {self.address_string()} - {fmt % args}")

    def _creds(self) -> set[str]:
        return {c for c in (TOKEN, CODE) if c}

    def _authorized(self) -> bool:
        creds = self._creds()
        if not creds:
            return True
        from urllib.parse import parse_qs

        parsed = urlparse(self.path)
        q = parse_qs(parsed.query)
        for key in ("token", "c", "code"):
            if q.get(key, [None])[0] in creds:
                return True
        parts = unquote(parsed.path).strip("/").split("/")
        if len(parts) >= 2 and parts[0] == "c" and parts[1] in creds:
            return True
        hdr = self.headers.get("X-KB-Token") or self.headers.get("X-KB-Code")
        return hdr in creds

    def do_GET(self) -> None:
        if not self._authorized():
            self.send_response(401)
            self.end_headers()
            self.wfile.write(b"Unauthorized")
            return

        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        self.code_prefix = ""
        parts = path.strip("/").split("/")
        if len(parts) >= 2 and parts[0] == "c" and parts[1] in self._creds():
            self.code_prefix = f"/c/{parts[1]}"
            path = "/" + "/".join(parts[2:]) if len(parts) > 2 else "/"

        if path in ("/", "/index.html", "/today", ""):
            html = INDEX_HTML.replace("__BASE__", self.code_prefix or "")
            if path == "/today":
                html = html.replace("static/manifest.webmanifest", "static/rixin.webmanifest")
            self._bytes(html.encode("utf-8"), "text/html; charset=utf-8")
            return

        if path.startswith("/static/"):
            self._static(path[len("/static/") :])
            return

        if path == "/api/units":
            self._json(load_index())
            return
        if path == "/api/facets":
            self._json(facets_payload())
            return
        if path == "/api/recent":
            self._json(load_recent())
            return
        if path == "/api/graphs":
            self._json(load_graphs())
            return
        if path == "/api/search":
            qs = parse_qs(parsed.query or "")
            q = (qs.get("q") or [""])[0]
            try:
                limit = int((qs.get("limit") or ["40"])[0])
            except ValueError:
                limit = 40
            self._json(search_entries(q, limit))
            return
        if path.startswith("/api/graph/"):
            gid = path.split("/", 3)[-1]
            data = (load_graphs().get("graphs") or {}).get(gid)
            if not data:
                self.send_error(404)
                return
            self._json(data)
            return
        if path.startswith("/api/unit/"):
            uid = path.split("/", 3)[-1]
            data = unit_payload(uid)
            if not data:
                self.send_error(404)
                return
            self._json(data)
            return

        # /api/learn/* 已并入日新（方案 C）；旧路径返回 410
        if path.startswith("/api/learn/"):
            self._json_status(410, {"error": "学习计划已并入日新", "use": "/api/rixin/today"})
            return

        # —— 日新 RIXIN ——
        if path == "/api/rixin/today":
            qs = parse_qs(parsed.query or "")
            raw_d = (qs.get("date") or [None])[0]
            ds = raw_d or rixin_store.rixin_today().isoformat()
            day = rixin_store.enrich_day(CHIRON, ds)
            day["rixin_today"] = rixin_store.rixin_today().isoformat()
            day["day_rollover_hour"] = rixin_store.DAY_ROLLOVER_HOUR
            self._json(day)
            return
        if path == "/api/rixin/week":
            qs = parse_qs(parsed.query or "")
            raw_d = (qs.get("anchor") or [None])[0]
            from datetime import date as _date

            anchor = _date.fromisoformat(raw_d) if raw_d else None
            self._json(rixin_store.week_bundle(CHIRON, anchor))
            return
        if path == "/api/rixin/stats":
            qs = parse_qs(parsed.query or "")
            rng = (qs.get("range") or ["week"])[0]
            if rng == "month":
                self._json(rixin_store.month_stats(CHIRON))
            elif rng == "all":
                self._json(rixin_store.all_stats(CHIRON))
            else:
                self._json(rixin_store.week_stats(CHIRON))
            return
        if path == "/api/rixin/milestones":
            self._json(rixin_store.milestones(CHIRON))
            return
        if path == "/api/rixin/review":
            qs = parse_qs(parsed.query or "")
            raw_d = (qs.get("anchor") or [""])[0]
            from datetime import date as _date
            anchor = None
            if raw_d:
                try:
                    anchor = _date.fromisoformat(raw_d)
                except ValueError:
                    self._json_status(400, {"error": "anchor 需 YYYY-MM-DD"})
                    return
            review = rixin_store.get_week_review(CHIRON, anchor)
            review["captures"] = rixin_inbox.week_captures(CHIRON, review["monday"]) if self._creds() else []
            self._json(review)
            return
        if path == "/api/rixin/ledger":
            ledger = rixin_store.load_ledger(CHIRON)
            ledger["envelopes_view"] = rixin_store.envelope_view(CHIRON)
            self._json(ledger)
            return
        if path == "/api/rixin/manage":
            qs = parse_qs(parsed.query or "")
            raw = (qs.get("week") or [None])[0]
            selected = (qs.get("series") or [None])[0]
            week = None
            if raw:
                try:
                    from datetime import date as _date
                    week = _date.fromisoformat(raw)
                except ValueError:
                    self._json_status(400, {"error": "week 需 YYYY-MM-DD"})
                    return
            self._json(rixin_manage.manage_bundle(CHIRON, week, selected=selected))
            return
        if path == "/api/rixin/play":
            qs = parse_qs(parsed.query or "")
            start = (qs.get("start") or [None])[0]
            end = (qs.get("end") or [None])[0]
            self._json({"sessions": rixin_extra.list_play_sessions(CHIRON, start, end),
                        "stats": rixin_extra.play_stats(CHIRON)})
            return
        if path == "/api/rixin/leisure-week":
            qs = parse_qs(parsed.query or "")
            raw_d = (qs.get("anchor") or [""])[0]
            from datetime import date as _date
            anchor = None
            if raw_d:
                try:
                    anchor = _date.fromisoformat(raw_d)
                except ValueError:
                    self._json_status(400, {"error": "anchor 需 YYYY-MM-DD"})
                    return
            self._json({"items": rixin_extra.collect_week_leisure(CHIRON, anchor)})
            return
        if path.startswith("/api/rixin/thumb/"):
            name = path.split("/")[-1]
            if not name or "/" in name or ".." in name:
                self.send_error(400)
                return
            tp = rixin_extra.thumbs_dir(CHIRON) / name
            if not tp.is_file() or tp.stat().st_size == 0:
                self.send_error(404)
                return
            ctype = "image/jpeg"
            if name.endswith(".png"):
                ctype = "image/png"
            self._bytes(tp.read_bytes(), ctype)
            return

        self.send_error(404)

    def do_POST(self) -> None:
        if not self._authorized():
            self.send_response(401)
            self.end_headers()
            self.wfile.write(b"Unauthorized")
            return

        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        parts = path.strip("/").split("/")
        if len(parts) >= 2 and parts[0] == "c" and parts[1] in self._creds():
            path = "/" + "/".join(parts[2:]) if len(parts) > 2 else "/"

        length = int(self.headers.get("Content-Length") or 0)
        # 媒体 base64 可至 ~12MB JSON；其余接口仍 1MB
        max_len = 14_000_000 if path == "/api/rixin/media" else 1_000_000
        if length > max_len:
            self.send_error(413)
            return
        raw = self.rfile.read(length) if length else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except json.JSONDecodeError:
            self._json_status(400, {"error": "无效 JSON"})
            return

        if path.startswith("/api/learn/"):
            self._json_status(410, {"error": "学习计划已并入日新", "use": "/api/rixin/todo"})
            return

        # —— 日新 RIXIN ——
        if path == "/api/rixin/capture":
            if not self._creds():
                self.send_error(403)
                return
            if not isinstance(payload, dict):
                self._json_status(400, {"error": "无效的记录"})
                return
            try:
                record_id = rixin_inbox.capture(CHIRON, payload.get("text"), payload.get("id"))
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            self._json({"ok": True, "id": record_id})
            return

        if path == "/api/rixin/todo":
            ds = (payload.get("date") or "").strip()
            tid = (payload.get("todo_id") or "").strip()
            done = bool(payload.get("done"))
            if not ds or not tid:
                self._json_status(400, {"error": "需要 date 与 todo_id"})
                return
            try:
                data = rixin_store.set_todo_done(CHIRON, ds, tid, done)
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data,
                        "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/todo-add":
            ds = (payload.get("date") or "").strip()
            title = (payload.get("title") or "").strip()
            if not ds or not title:
                self._json_status(400, {"error": "需要 date 与 title"})
                return
            try:
                data = rixin_store.add_extra_todo(
                    CHIRON,
                    ds,
                    title=title,
                    track=(payload.get("track") or "admin"),
                    kind=(payload.get("kind") or "errand"),
                    estimate_min=payload.get("estimate_min") or 30,
                    notes=(payload.get("notes") or ""),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data,
                        "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/todo-remove":
            ds = (payload.get("date") or "").strip()
            tid = (payload.get("todo_id") or "").strip()
            if not ds or not tid:
                self._json_status(400, {"error": "需要 date 与 todo_id"})
                return
            try:
                data = rixin_store.remove_extra_todo(CHIRON, ds, tid)
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data,
                        "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/wake":
            ds = (payload.get("date") or "").strip()
            tid = (payload.get("todo_id") or "").strip()
            wake = (payload.get("wake") or "").strip()
            if not ds or not tid or not wake:
                self._json_status(400, {"error": "需要 date、todo_id 与 wake"})
                return
            try:
                data = rixin_store.complete_wake_actual(CHIRON, ds, tid, wake)
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data,
                        "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/defer":
            ds = (payload.get("date") or "").strip()
            tid = (payload.get("todo_id") or "").strip()
            if not ds or not tid:
                self._json_status(400, {"error": "需要 date 与 todo_id"})
                return
            try:
                data = rixin_store.defer_todo(CHIRON, ds, tid)
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data,
                        "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/skill-skip":
            ds = (payload.get("date") or "").strip()
            if not ds:
                self._json_status(400, {"error": "需要 date"})
                return
            try:
                data = rixin_store.skip_skill_day(CHIRON, ds)
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data,
                        "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/log":
            ds = (payload.get("date") or "").strip()
            if not ds:
                self._json_status(400, {"error": "需要 date"})
                return
            metrics = payload.get("metrics") or {}
            if payload.get("tomorrow") is not None:
                metrics["tomorrow"] = payload.get("tomorrow")
            if payload.get("note_milestone") is not None:
                metrics["note_milestone"] = payload.get("note_milestone")
            if isinstance(payload.get("leisure"), dict):
                metrics["leisure"] = payload.get("leisure")
            note = payload.get("note")
            try:
                data = rixin_store.save_metrics(CHIRON, ds, metrics, note)
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "log": data, "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/ledger/debt":
            debt_id = (payload.get("debt_id") or "").strip()
            if not debt_id:
                self._json_status(400, {"error": "需要 debt_id"})
                return
            patch = payload.get("patch") or {}
            note = payload.get("note")
            try:
                data = rixin_store.update_debt(CHIRON, debt_id, patch, note)
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "ledger": data})
            return

        if path == "/api/rixin/ledger/cash":
            on_hand = payload.get("on_hand")
            burn = payload.get("monthly_burn")
            try:
                data = rixin_store.update_cash(CHIRON, on_hand, burn)
            except (OSError, ValueError, TypeError) as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "ledger": data, "envelopes": rixin_store.envelope_view(CHIRON)})
            return

        if path == "/api/rixin/ledger/envelopes":
            week_raw = payload.get("week_start")
            week = None
            if week_raw:
                try:
                    from datetime import date as _date
                    week = _date.fromisoformat(str(week_raw)[:10])
                except ValueError:
                    self._json_status(400, {"error": "week_start 需 YYYY-MM-DD"})
                    return
            try:
                data = rixin_store.update_envelopes(
                    CHIRON,
                    payload.get("allocated"),
                    payload.get("next_due"),
                    week_start=week,
                    budget=payload.get("budget"),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except (OSError, TypeError) as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({
                "ok": True,
                "ledger": data,
                "envelopes": rixin_store.envelope_view(CHIRON, week),
            })
            return

        if path == "/api/rixin/manage/add":
            title = (payload.get("title") or "").strip()
            series_id = payload.get("series_id")
            if series_id == "":
                series_id = None
            try:
                bundle = rixin_manage.add_result(
                    CHIRON,
                    series_id=series_id,
                    title=title,
                    date_s=payload.get("date"),
                    time_s=payload.get("time"),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/reschedule":
            item_id = (payload.get("item_id") or "").strip()
            if not item_id:
                self._json_status(400, {"error": "需要 item_id"})
                return
            try:
                bundle = rixin_manage.reschedule_result(
                    CHIRON,
                    item_id=item_id,
                    date_s=payload.get("date"),
                    time_s=payload.get("time"),
                    series_id=payload.get("series_id"),
                    abandon=bool(payload.get("abandon")),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/step":
            item_id = (payload.get("item_id") or "").strip()
            step = (payload.get("step") or "").strip()
            try:
                bundle = rixin_manage.add_step(CHIRON, item_id=item_id, step=step)
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/money":
            # 一张表：账面 + 本周能支配 + 四信封
            week_raw = payload.get("week_start")
            week = None
            if week_raw:
                try:
                    from datetime import date as _date
                    week = _date.fromisoformat(str(week_raw)[:10])
                except ValueError:
                    self._json_status(400, {"error": "week_start 需 YYYY-MM-DD"})
                    return
            try:
                if payload.get("on_hand") is not None:
                    rixin_store.update_cash(CHIRON, payload.get("on_hand"), payload.get("monthly_burn"))
                data = rixin_store.update_envelopes(
                    CHIRON,
                    payload.get("allocated"),
                    None,
                    week_start=week,
                    budget=payload.get("budget"),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except (OSError, TypeError) as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({
                "ok": True,
                "ledger": data,
                "envelopes": rixin_store.envelope_view(CHIRON, week),
                "manage": rixin_manage.manage_bundle(CHIRON, week),
            })
            return

        if path == "/api/rixin/manage/series-add":
            try:
                bundle = rixin_series.add_series(
                    CHIRON,
                    name=str(payload.get("name") or ""),
                    goal=str(payload.get("goal") or ""),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/series-propose":
            try:
                draft = rixin_series.propose_series(
                    CHIRON,
                    name=str(payload.get("name") or ""),
                    goal=str(payload.get("goal") or ""),
                    mode=str(payload.get("mode") or "create"),
                    series_id=(payload.get("series_id") or None),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            self._json(draft)
            return

        if path == "/api/rixin/manage/series-adopt":
            try:
                bundle = rixin_series.adopt_series_draft(
                    CHIRON,
                    name=str(payload.get("name") or ""),
                    goal=str(payload.get("goal") or ""),
                    series_id=(payload.get("series_id") or None),
                    tasks=list(payload.get("tasks") or []),
                    replace_unfinished=bool(payload.get("replace_unfinished")),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/plan-reschedule":
            try:
                if payload.get("batch_drift"):
                    bundle = rixin_series.reschedule_drift_batch(
                        CHIRON,
                        series_id=str(payload.get("series_id") or ""),
                        target_date=(payload.get("date") or None),
                    )
                else:
                    bundle = rixin_series.reschedule_plan_todo(
                        CHIRON,
                        todo_id=str(payload.get("todo_id") or ""),
                        new_date=str(payload.get("date") or ""),
                    )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/calendar-preview":
            raw = (payload.get("week") or "").strip()
            week = None
            if raw:
                try:
                    from datetime import date as _date
                    week = _date.fromisoformat(raw)
                except ValueError:
                    self._json_status(400, {"error": "week 需 YYYY-MM-DD"})
                    return
            try:
                self._json({"ok": True, "preview": rixin_calendar.diff_calendar(CHIRON, week)})
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
            return

        if path == "/api/rixin/manage/calendar-write":
            raw = (payload.get("week") or "").strip()
            week = None
            if raw:
                try:
                    from datetime import date as _date
                    week = _date.fromisoformat(raw)
                except ValueError:
                    self._json_status(400, {"error": "week 需 YYYY-MM-DD"})
                    return
            wipe_first = bool(payload.get("wipe") or payload.get("wipe_first"))
            try:
                result = rixin_calendar.write_calendar(CHIRON, week, wipe_first=wipe_first)
            except RuntimeError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, **result})
            return

        if path == "/api/rixin/manage/plan-edit":
            try:
                bundle = rixin_series.update_plan_todo(
                    CHIRON,
                    todo_id=str(payload.get("todo_id") or ""),
                    title=(payload.get("title") if "title" in payload else None),
                    new_date=(str(payload.get("date")).strip() if payload.get("date") else None),
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/manage/plan-delete":
            try:
                bundle = rixin_series.delete_plan_todo(
                    CHIRON, todo_id=str(payload.get("todo_id") or "")
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "manage": bundle})
            return

        if path == "/api/rixin/play":
            try:
                row = rixin_extra.add_play_session(CHIRON, payload)
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "session": row, "stats": rixin_extra.play_stats(CHIRON)})
            return

        if path == "/api/rixin/leisure-deposit":
            raw_d = (payload.get("anchor") or "").strip()
            from datetime import date as _date
            anchor = None
            if raw_d:
                try:
                    anchor = _date.fromisoformat(raw_d)
                except ValueError:
                    self._json_status(400, {"error": "anchor 需为 YYYY-MM-DD"})
                    return
            try:
                meta = rixin_extra.deposit_leisure_week(CHIRON, anchor, dry_run=bool(payload.get("dry_run")))
            except Exception as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json(meta)
            return

        if path == "/api/rixin/media":
            import base64
            ds = (payload.get("date") or "").strip()
            b64 = payload.get("data_base64") or ""
            if not ds or not b64:
                self._json_status(400, {"error": "需要 date 与 data_base64"})
                return
            if "," in b64 and b64.strip().startswith("data:"):
                b64 = b64.split(",", 1)[1]
            try:
                raw_b = base64.b64decode(b64, validate=False)
            except Exception:
                self._json_status(400, {"error": "base64 无效"})
                return
            try:
                entry = rixin_extra.save_day_media(
                    CHIRON,
                    ds,
                    raw_b,
                    payload.get("filename") or "photo.jpg",
                    caption=payload.get("caption") or "",
                    mime=payload.get("mime") or "",
                )
            except ValueError as exc:
                self._json_status(400, {"error": str(exc)})
                return
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "media": entry, "day": rixin_store.enrich_day(CHIRON, ds)})
            return

        if path == "/api/rixin/review-draft":
            raw_d = (payload.get("anchor") or "").strip()
            from datetime import date as _date

            anchor = None
            if raw_d:
                try:
                    anchor = _date.fromisoformat(raw_d)
                except ValueError:
                    self._json_status(400, {"error": "anchor 需为 YYYY-MM-DD"})
                    return
            try:
                meta = rixin_store.write_review_draft(CHIRON, anchor)
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, **meta})
            return

        if path == "/api/rixin/review-self":
            raw_d = (payload.get("anchor") or "").strip()
            from datetime import date as _date

            anchor = None
            if raw_d:
                try:
                    anchor = _date.fromisoformat(raw_d)
                except ValueError:
                    self._json_status(400, {"error": "anchor 需为 YYYY-MM-DD"})
                    return
            try:
                data = rixin_store.save_review_self(
                    CHIRON,
                    anchor,
                    payload.get("progress") or "",
                    payload.get("blocker") or "",
                    payload.get("next") or "",
                )
            except OSError as exc:
                self._json_status(500, {"error": str(exc)})
                return
            self._json({"ok": True, "review": data})
            return

        if path == "/api/rixin/review-apply":
            raw_d = (payload.get("anchor") or "").strip()
            from datetime import date as _date

            anchor = None
            if raw_d:
                try:
                    anchor = _date.fromisoformat(raw_d)
                except ValueError:
                    self._json_status(400, {"error": "anchor 需为 YYYY-MM-DD"})
                    return
            ids = payload.get("proposal_ids") or []
            if not isinstance(ids, list) or not ids:
                self._json_status(400, {"error": "需要 proposal_ids 非空数组"})
                return
            try:
                data = rixin_store.apply_review_proposals(CHIRON, anchor, [str(x) for x in ids])
            except (ValueError, OSError) as exc:
                self._json_status(400, {"error": str(exc)})
                return
            self._json({"ok": True, "review": data})
            return

        if path != "/api/review":
            self.send_error(404)
            return

        if not REVIEW_AGENT.is_file():
            self._json_status(503, {"error": "review_agent.mjs 缺失"})
            return

        try:
            proc = subprocess.run(
                [NODE_BIN, str(REVIEW_AGENT)],
                input=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                capture_output=True,
                timeout=180,
                cwd=str(WEB_ROOT),
            )
        except subprocess.TimeoutExpired:
            self._json_status(504, {"error": "评审超时（>180s）"})
            return
        except OSError as exc:
            self._json_status(500, {"error": f"无法启动 node: {exc}"})
            return

        out = (proc.stdout or b"").decode("utf-8", errors="replace").strip()
        if not out:
            err = (proc.stderr or b"").decode("utf-8", errors="replace")[:800]
            self._json_status(500, {"error": err or "review agent 无输出"})
            return
        try:
            data = json.loads(out)
        except json.JSONDecodeError:
            self._json_status(500, {"error": "review agent 返回非 JSON", "raw": out[:400]})
            return

        status = int(data.pop("status", 200) or 200)
        self._json_status(status, data)

    def _json(self, obj: object) -> None:
        self._bytes(json.dumps(obj, ensure_ascii=False, indent=2).encode("utf-8"), "application/json; charset=utf-8")

    def _json_status(self, status: int, obj: object) -> None:
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _bytes(self, data: bytes, ctype: str, *, cache: str = "no-store") -> None:
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(data)

    def _static(self, rel: str) -> None:
        if ".." in rel or rel.startswith("/"):
            self.send_error(400)
            return
        path = (STATIC / rel).resolve()
        if not str(path).startswith(str(STATIC)) or not path.is_file():
            self.send_error(404)
            return
        ctype = "application/octet-stream"
        if path.suffix in (".html", ".htm"):
            ctype = "text/html; charset=utf-8"
        elif path.suffix == ".css":
            ctype = "text/css; charset=utf-8"
        elif path.suffix == ".js":
            ctype = "application/javascript; charset=utf-8"
        elif path.suffix == ".svg":
            ctype = "image/svg+xml"
        elif path.suffix == ".png":
            ctype = "image/png"
        elif path.suffix in (".jpg", ".jpeg"):
            ctype = "image/jpeg"
        elif path.suffix == ".webp":
            ctype = "image/webp"
        elif path.suffix == ".webmanifest" or path.name.endswith(".webmanifest"):
            ctype = "application/manifest+json; charset=utf-8"
        elif path.suffix == ".txt" or path.suffix == ".md":
            ctype = "text/plain; charset=utf-8"
        # CSS/JS：短缓存 + 必须再验证，避免 PWA 桌面快捷长时间卡旧壳
        if path.suffix in (".css", ".js", ".webmanifest"):
            cache = "no-cache"
        else:
            cache = "public, max-age=120"
        self._bytes(path.read_bytes(), ctype, cache=cache)


def main() -> None:
    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    n = load_index().get("count") or len(load_index().get("units") or [])
    print(f"Chiron chronicle :{PORT} root={CHIRON} units={n} static={STATIC}")
    httpd.serve_forever()


if __name__ == "__main__":
    main()
