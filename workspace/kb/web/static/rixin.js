/* 日新 RIXIN · 今日打卡 + 周历（对齐 learn.js 控制器模式） */
(() => {
  const TRACKS = [
    { id: "job", zh: "求职", weight: "50%", cls: "t-job" },
    { id: "gig", zh: "接单", weight: "25%", cls: "t-income" },
    { id: "skill", zh: "技能", weight: "15%", cls: "t-skill" },
    { id: "admin", zh: "行政", weight: "机动", cls: "t-admin" },
    { id: "body", zh: "身体", weight: "底线", cls: "t-body" },
  ];
  const KIND_LABEL = {
    errand: "办事", doc: "文档", apply: "投递", outreach: "触达",
    read: "读卡", code: "编码", interview: "面试", review: "复盘",
    fitness: "运动", speaking: "口语", course: "课程", watch: "观赛",
  };
  const GRAPH_BADGE = { agent: "Agent", "client-flutter": "Flutter" };
  const EVENING_OPEN_KEY = "rixin.eveningOpen";
  const METRIC_DEFS = [
    { key: "apply", label: "投递", step: 1 },
    { key: "outreach", label: "触达", step: 1 },
    { key: "interview", label: "面试", step: 1 },
    { key: "retro", label: "复盘", step: 1 },
    { key: "learn_min", label: "学习", step: 15, unit: "min" },
    { key: "speaking_min", label: "口语", step: 10, unit: "min" },
    { key: "fitness_min", label: "运动", step: 10, unit: "min" },
    { key: "drama_min", label: "看剧", step: 15, unit: "min" },
    { key: "game_min", label: "游戏", step: 15, unit: "min" },
  ];
  /* 收支常用类；非常用写备注。花费可多笔自由金额，汇总进 metrics.expense */
  const EXPENSE_CATS = [
    { id: "food", zh: "餐饮" },
    { id: "transit", zh: "交通" },
    { id: "housing", zh: "住房" },
    { id: "daily", zh: "日用" },
    { id: "betel_smoke", zh: "槟榔烟" },
    { id: "other_out", zh: "其他" },
  ];
  const INCOME_CATS = [
    { id: "job", zh: "工资" },
    { id: "gig", zh: "兼职" },
    { id: "benefit", zh: "补助提取" },
    { id: "other_in", zh: "其他" },
  ];
  const EXPENSE_CAT_ZH = Object.fromEntries(EXPENSE_CATS.map((c) => [c.id, c.zh]));
  const INCOME_CAT_ZH = Object.fromEntries(INCOME_CATS.map((c) => [c.id, c.zh]));
  function expenseLinesFromMetrics(m) {
    const raw = (m && m.expenses) || null;
    if (Array.isArray(raw) && raw.length) {
      return raw.map((x) => ({
        amount: Math.max(0, Number(x.amount) || 0),
        cat: x.cat || "",
        note: x.note || "",
      }));
    }
    if (m && (m.expense != null || m.expense_cat || m.expense_note)) {
      return [
        {
          amount: Math.max(0, Number(m.expense) || 0),
          cat: m.expense_cat || "",
          note: m.expense_note || "",
        },
      ];
    }
    return [];
  }

  function expenseCatOptionsHtml(selected) {
    return [`<option value="">类别</option>`]
      .concat(
        EXPENSE_CATS.map(
          (c) =>
            `<option value="${c.id}"${selected === c.id ? " selected" : ""}>${c.zh}</option>`
        )
      )
      .join("");
  }

  function expenseRowsHtml(lines) {
    if (!lines.length) {
      return `<p class="rx-hint">还没有花费，点下方加一笔</p>`;
    }
    return lines
      .map(
        (row, i) => `<div class="rx-exp-row" data-exp-row="${i}">
          <input class="rx-chip-input rx-exp-amt" data-exp-amt type="number" min="0" step="1" inputmode="numeric" placeholder="金额" value="${row.amount || ""}"/>
          <span class="rx-sel-wrap"><select data-exp-cat>${expenseCatOptionsHtml(row.cat)}</select><i class="rx-sel-arrow"></i></span>
          <input class="rx-chip-input rx-grow" data-exp-note maxlength="80" placeholder="备注" value="${esc(row.note || "")}"/>
          <button type="button" class="rx-exp-del" data-exp-del title="删除">×</button>
        </div>`
      )
      .join("");
  }

  function moneyChipsHtml(m) {
    const chip = (filled, text) =>
      `<span class="rx-chip${filled ? " filled" : ""}">${esc(text)}</span>`;
    const expLines = expenseLinesFromMetrics(m);
    const expTotal = expLines.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const expChip =
      expTotal > 0 || expLines.length
        ? chip(
            true,
            expLines.length > 1
              ? `−${expTotal}·${expLines.length}笔`
              : `−${expTotal}${
                  expLines[0] && expLines[0].cat
                    ? "·" + (EXPENSE_CAT_ZH[expLines[0].cat] || "")
                    : ""
                }`
          )
        : chip(false, "花费未填");
    const incChip =
      m.income != null
        ? chip(
            true,
            m.income_cat
              ? `+${m.income}·${INCOME_CAT_ZH[m.income_cat] || ""}`
              : `+${m.income}`
          )
        : chip(false, "收入未填");
    return expChip + incChip;
  }

  function moneyPanelInnerHtml(m) {
    const expLines = expenseLinesFromMetrics(m);
    const expTotal = expLines.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const expenseBlock = `<div class="rx-money-block" data-money-expense>
          <div class="rx-money-head"><span>花费</span><strong>合计 −${expTotal}</strong></div>
          <div class="rx-exp-list">${expenseRowsHtml(expLines)}</div>
          <div class="rx-ev-row"><label></label><button type="button" class="rx-save" data-exp-add>＋ 加一笔</button></div>
        </div>`;
    const curAmt = m.income;
    const curCat = m.income_cat || "";
    const curNote = m.income_note || "";
    const iCatOpts = [`<option value="">类别</option>`]
      .concat(
        INCOME_CATS.map(
          (c) =>
            `<option value="${c.id}"${curCat === c.id ? " selected" : ""}>${c.zh}</option>`
        )
      )
      .join("");
    const incomeBlock = `<div class="rx-money-block" data-money-income>
          <div class="rx-money-head"><span>收入</span>${curAmt != null ? `<strong>+${curAmt}</strong>` : "<strong></strong>"}</div>
          <div class="rx-ev-row"><label>金额</label>
            <input class="rx-chip-input" data-income-amt type="number" min="0" step="1" inputmode="numeric" placeholder="输入数字" value="${curAmt != null ? curAmt : ""}"/>
            <span class="rx-sel-wrap"><select data-money-cat="income">${iCatOpts}</select><i class="rx-sel-arrow"></i></span>
          </div>
          <div class="rx-ev-row"><label></label>
            <input class="rx-chip-input rx-grow" data-money-note="income" maxlength="80" placeholder="备注（失业金/公积金等）" value="${esc(curNote)}"/>
          </div>
        </div>`;
    return expenseBlock + incomeBlock;
  }
  const WD_ZH = ["一", "二", "三", "四", "五", "六", "日"];
  /* 心情表情：底层仍存 1–5，与已有 log / 预警逻辑兼容 */
  const MOOD_FACES = [
    { v: 1, face: "😞", label: "很差" },
    { v: 2, face: "😕", label: "偏低" },
    { v: 3, face: "😐", label: "一般" },
    { v: 4, face: "🙂", label: "不错" },
    { v: 5, face: "😄", label: "很好" },
  ];
  const DIET_OPTS = [
    { v: "ok", label: "✅ 按计划" },
    { v: "over", label: "⚠️ 吃多了" },
    { v: "out", label: "❌ 外食" },
  ];
  function moodFace(v) {
    const hit = MOOD_FACES.find((m) => m.v === v);
    return hit ? hit.face : "";
  }
  function dietDot(status) {
    if (status === "ok") return "🟢";
    if (status === "over") return "🟡";
    if (status === "out") return "🔴";
    return "";
  }

  function api(base, path, opts) {
    return fetch(base + path, {
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      ...opts,
    }).then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || String(r.status));
      return data;
    });
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseISO(d) {
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day);
  }

  function addDays(iso, n) {
    const dt = parseISO(iso);
    dt.setDate(dt.getDate() + n);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function todayIso() {
    const dt = new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function createController(opts) {
    const state = {
      view: "today",
      date: null,          // 今日视图选中日期
      day: null,           // /api/rixin/today
      stats: null,         // /api/rixin/stats?range=week
      week: null,          // /api/rixin/week
      leisureHint: "",
      playStats: null,
      anchor: null,        // 周历锚点
      weekSel: null,       // 周历选中日期
      savedHint: "",
      draftPath: "",
      peekOpen: false, // 布局 E：今日回顾侧滑
      peekScrollTop: 0, // 侧滑内操作 rerender 后恢复滚动，避免弹回顶端
      eveningOpen: (() => {
        try {
          return JSON.parse(localStorage.getItem(EVENING_OPEN_KEY) || "{}");
        } catch (_) {
          return {};
        }
      })(),
      weekTrackFilter: null, // 周历五轨筛选：null=全部，或 track id
    };

    async function loadDay(dateIso) {
      const ds = dateIso || state.date || todayIso();
      const q = `?date=${encodeURIComponent(ds)}`;
      const [day, stats] = await Promise.all([
        api(opts.base(), `/api/rixin/today${q}`),
        api(opts.base(), `/api/rixin/stats?range=week`),
      ]);
      state.day = day;
      state.stats = stats;
      state.date = day.date;
      state.savedHint = "";
    }

    async function loadWeek(anchorIso) {
      const q = anchorIso ? `?anchor=${encodeURIComponent(anchorIso)}` : "";
      const [week, stats] = await Promise.all([
        api(opts.base(), `/api/rixin/week${q}`),
        api(opts.base(), `/api/rixin/stats?range=week${anchorIso ? `&anchor=${encodeURIComponent(anchorIso)}` : ""}`),
      ]);
      state.week = week;
      state.stats = stats;
      state.anchor = week.monday;
      if (!state.weekSel || state.weekSel < week.monday || state.weekSel > week.sunday) {
        state.weekSel =
          week.today >= week.monday && week.today <= week.sunday ? week.today : week.monday;
      }
    }

    /* ---------------- 今日页 ---------------- */

    function statsStripHtml() {
      const st = state.stats || {};
      const streak = st.streak ?? 0;
      const runway = st.cash && st.cash.runway_days != null ? st.cash.runway_days : null;
      const rate = st.todos ? Math.round((st.todos.rate || 0) * 100) : 0;
      return `<div class="rx-stats">
        <div class="rx-stat"><strong data-count="${streak}">0</strong><span>连续天数</span></div>
        <div class="rx-stat"><strong>${runway == null ? "—" : `<span data-count="${runway}">0</span><em>天</em>`}</strong><span>现金跑道</span></div>
        <div class="rx-stat"><strong><span data-count="${rate}">0</span><em>%</em></strong><span>本周完成</span></div>
      </div>`;
    }

    function tabsHtml() {
      const on = state.view;
      return `<nav class="rx-tabs">
        <button type="button" data-rx-tab="today" class="${on === "today" ? "on" : ""}">今日</button>
        <button type="button" data-rx-tab="week" class="${on === "week" ? "on" : ""}">周历</button>
      </nav>`;
    }

    function itemHtml(t, dateIso) {
      const badge = GRAPH_BADGE[t.graph_id] || "";
      const kind = KIND_LABEL[t.kind] || t.kind || "";
      /* 课程类：徽标 + kind + node_title 作主标题（node_id 退到摘要里） */
      const mainTitle = t.node_title && badge ? `${kind} · ${t.node_title}` : t.title;
      const expandable = !!(t.node_blurb || t.notes || t.practice_path);
      const meta = [badge ? "" : kind, t.estimate_min ? `${t.estimate_min}min` : ""]
        .filter(Boolean)
        .join(" · ");
      const drawer = expandable
        ? `<div class="rx-drawer"><div class="rx-drawer-in">
            <div class="rx-card-sum">
              ${t.node_title ? `<div class="rx-sum-title">${esc(t.node_title)}${t.node_id ? ` <span class="rx-sum-path">${esc(t.node_id)}</span>` : ""}</div>` : ""}
              ${t.node_blurb ? `<div>${esc(t.node_blurb)}</div>` : ""}
              ${t.practice_path ? `<div class="rx-sum-path">练习 → ${esc(t.practice_path)}</div>` : ""}
              ${t.notes ? `<div>${esc(t.notes)}</div>` : ""}
              ${t.graph_id && t.node_id ? `<button type="button" class="rx-open-card" data-rx-node="${esc(t.node_id)}" data-rx-graph="${esc(t.graph_id)}">打开知识卡 →</button>` : ""}
              ${t.ref_u ? `<button type="button" class="rx-open-card" data-rx-unit="${esc(t.ref_u)}">${esc(t.ref_label || "相关知识")} →</button>` : ""}
            </div>
          </div></div>`
        : "";
      /* 周历带 dateIso → 用 data-rx-todo-sel；今日页用 data-rx-todo */
      const checkAttr = dateIso
        ? `data-rx-todo-sel="${esc(t.id)}" data-date="${esc(dateIso)}"`
        : `data-rx-todo="${esc(t.id)}"`;
      const trackDot = dateIso
        ? (() => {
            const tr = TRACKS.find((x) => x.id === t.track);
            return tr ? `<i class="rx-dot ${tr.cls}" style="margin-right:.35rem"></i>` : "";
          })()
        : "";
      return `<li class="rx-item${t.done ? " done" : ""}${expandable ? " rx-x" : ""}">
        <button type="button" class="rx-check" ${checkAttr} aria-label="完成">${t.done ? "✓" : ""}</button>
        <div class="rx-main">
          <div class="rx-line">
            <span class="rx-title">${trackDot}${badge ? `<span class="rx-badge">${badge}</span>` : ""}${esc(mainTitle)}${t.milestone ? `<span class="rx-ms">${esc(t.milestone)}</span>` : ""}</span>
            ${expandable ? `<i class="rx-chev">▾</i>` : ""}
          </div>
          ${drawer}
        </div>
        <span class="rx-meta">${esc(meta)}</span>
      </li>`;
    }

    function trackHtml(track, todos) {
      if (!todos.length) return "";
      const done = todos.filter((t) => t.done).length;
      /* 必须包一层：map(fn) 会把 index 当第 2 参，truthy 后误渲轨道色点 */
      const items = todos.map((t) => itemHtml(t)).join("");
      return `<section class="rx-track ${track.cls}${done === todos.length ? " all-done" : ""}">
        <header><i class="rx-dot"></i><h3>${track.zh}</h3><span class="rx-weight">${track.weight}</span><span class="rx-quota">${done} / ${todos.length}</span></header>
        <ul class="rx-list">${items}</ul>
      </section>`;
    }

    function mealHtml(meal, { openable } = { openable: true }) {
      if (!meal || !meal.dish) return "";
      const id = "meal";
      const open = !!(state.eveningOpen && state.eveningOpen[id]);
      const teachOpen = !!(state.eveningOpen && state.eveningOpen.mealTeach);
      const head = `${meal.icon || "🍽"} 今日吃什么`;
      const dishBtn = `<button type="button" class="rx-dish-link" data-meal-teach title="查看做法与教学">${esc(meal.dish)} <span>做法 ▸</span></button>`;
      const teach = `<div class="rx-meal-teach${teachOpen ? " open" : ""}" id="rx-meal-teach">
        <header><strong>怎么做</strong><button type="button" class="rx-day-nav" data-meal-teach-close title="收起">×</button></header>
        ${meal.how ? `<p class="rx-meal-how">${esc(meal.how)}</p>` : `<p class="rx-hint">暂无分步做法，可用下方教学搜索。</p>`}
        ${meal.veg ? `<div class="rx-meal-row"><span>蔬菜</span>${esc(meal.veg)}</div>` : ""}
        ${meal.carb ? `<div class="rx-meal-row"><span>碳水</span>${esc(meal.carb)}</div>` : ""}
        ${meal.buy ? `<div class="rx-meal-row"><span>采购</span>${esc(meal.buy)}</div>` : ""}
        ${meal.tip ? `<div class="rx-meal-tip">减脂：${esc(meal.tip)}</div>` : ""}
        <div class="rx-meal-teach-actions">
          ${meal.video
            ? `<a class="rx-teach-btn" target="_blank" rel="noopener" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(meal.video)}">B站教学「${esc(meal.video)}」</a>`
            : `<a class="rx-teach-btn" target="_blank" rel="noopener" href="https://search.bilibili.com/all?keyword=${encodeURIComponent(meal.dish + " 做法")}">B站搜做法</a>`}
          <a class="rx-teach-btn ghost" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(meal.dish + " recipe")}">YouTube</a>
        </div>
        ${meal.next_hint ? `<div class="rx-meal-next">${esc(meal.next_hint)}</div>` : ""}
      </div>`;
      const body = `<div class="rx-meal-body">
        <div class="rx-meal-dish">${dishBtn}</div>
        <p class="rx-hint">点菜名看步骤与教学</p>
        ${teach}
      </div>`;
      if (!openable) return `<section class="rx-meal">${head}${body}</section>`;
      return `<div class="rx-acc rx-meal-acc${open ? " open" : ""}" data-acc="${id}">
        <button type="button" class="rx-acc-h">${head}<span class="rx-acc-chips"><span class="rx-chip filled">${esc((meal.dish || "").slice(0, 14))}${(meal.dish || "").length > 14 ? "…" : ""}</span></span><i class="rx-chev">▾</i></button>
        <div class="rx-drawer"><div class="rx-drawer-in"><div>${body}</div></div></div>
      </div>`;
    }

    function reviewDue() {
      const m = (state.day && state.day.metrics) || {};
      const isToday = state.day && state.day.date === todayIso();
      return !!(isToday && new Date().getHours() >= 21 && m.mood == null);
    }

    function eveningHtml() {
      const m = (state.day && state.day.metrics) || {};
      const auto = (state.day && state.day.metrics_auto) || {};
      const openSet = state.eveningOpen || {};
      const moods = MOOD_FACES.map(
        (f) =>
          `<button type="button" class="rx-mood${m.mood === f.v ? " on" : ""}" data-mood="${f.v}" title="${f.label}" aria-label="${f.label}">${f.face}</button>`
      ).join("");
      const dietBtns = DIET_OPTS.map(
        (o) =>
          `<button type="button" class="rx-diet${m.diet_status === o.v ? " on" : ""}" data-diet="${o.v}">${o.label}</button>`
      ).join("");
      const dietNoteOpen = m.diet_status === "over" || m.diet_status === "out";
      const chip = (filled, text) => `<span class="rx-chip${filled ? " filled" : ""}">${esc(text)}</span>`;
      const moneyChips = moneyChipsHtml(m);
      const moneyInner = moneyPanelInnerHtml(m);
      const mrows = METRIC_DEFS.map((d) => {
        const v = m[d.key] || 0;
        const a = auto[d.key] || 0;
        return `<div class="rx-mrow${v ? "" : " zero"}">
          <label>${d.label}</label>
          ${a > 0 ? `<span class="rx-mauto">联动 +${a}${d.unit || ""}</span>` : ""}
          <span class="rx-mctl">
            <button type="button" data-metric="${d.key}" data-dir="-1">−</button>
            <span class="rx-step-v">${v}${d.unit ? `<em>${d.unit}</em>` : ""}</span>
            <button type="button" data-metric="${d.key}" data-dir="1">+</button>
          </span>
        </div>`;
      }).join("");
      const metricChips =
        METRIC_DEFS.map((d) => {
          const v = m[d.key] || 0;
          return v ? chip(true, `${d.label} ${v}${d.unit || ""}`) : "";
        })
          .filter(Boolean)
          .join("") || chip(false, "未填");
      const lifeChips =
        (m.wake ? chip(true, `${esc(m.wake)} 起`) : chip(false, "起床未填")) +
        (state.day && state.day.tomorrow ? chip(true, "首事已填") : chip(false, "首事未填"));
      const lv = (state.day && state.day.leisure) || {};
      const leisureChips =
        (lv.drama_title || lv.game_title || m.drama_min || m.game_min
          ? chip(true, [lv.drama_title && "剧", lv.game_title && "游", m.drama_min && `${m.drama_min}′剧`, m.game_min && `${m.game_min}′游`].filter(Boolean).slice(0, 2).join("·"))
          : chip(false, "未记"));
      const due = reviewDue();
      const accOpen = (id) => openSet[id] === true;
      const acc = (id, title, chips, inner) => `<div class="rx-acc rx-acc-sub${accOpen(id) ? " open" : ""}" data-acc="${id}">
        <button type="button" class="rx-acc-h">${title}<span class="rx-acc-chips">${chips}</span><i class="rx-chev">▾</i></button>
        <div class="rx-drawer"><div class="rx-drawer-in"><div>${inner}</div></div></div>
      </div>`;
      const msOn = !!(state.day && state.day.note_milestone);
      const moreOpen = accOpen("more");
      const mealBlock = state.day && state.day.meal ? mealHtml(state.day.meal) : "";
      return `<div class="rx-evening${due ? " due" : ""}">
        ${mealBlock ? `<div class="rx-peek-card rx-peek-meal">${mealBlock}</div>` : ""}
        <div class="rx-peek-card rx-ev-core">
          <p class="rx-peek-sec">核心 · 30 秒</p>
          <div class="rx-ev-row"><label>感觉如何</label><div class="rx-moods">${moods}</div></div>
          <div class="rx-ev-row"><label>吃得怎样</label><div class="rx-diets">${dietBtns}</div></div>
          ${dietNoteOpen ? `<div class="rx-ev-row"><label></label><input class="rx-chip-input rx-grow" id="rx-diet-note" placeholder="${m.diet_status === "over" ? "多吃了什么（可选）" : "吃了什么（可选）"}" value="${esc(m.diet_note || "")}"/></div>` : ""}
          <div class="rx-note-block">
            <div class="rx-note-head">
              <span>今天记住什么</span>
              <button type="button" class="rx-ms-toggle${msOn ? " on" : ""}" id="rx-note-ms" aria-pressed="${msOn ? "true" : "false"}">记为人生节点</button>
            </div>
            <textarea class="rx-note-area" id="rx-note" rows="5" maxlength="800" placeholder="今天最值得记住的事（可写长一点，进人生库复盘）">${esc(state.day.note || "")}</textarea>
            <div class="rx-note-foot">
              <button type="button" class="rx-save" id="rx-save-note">保存</button>
              <span class="rx-hint" id="rx-saved">${esc(state.savedHint)}</span>
            </div>
          </div>
        </div>
        <div class="rx-peek-card rx-peek-more">
          <div class="rx-acc${moreOpen ? " open" : ""}" data-acc="more">
            <button type="button" class="rx-acc-h">补充<span class="rx-acc-chips">${leisureChips}${moneyChips}${metricChips}${lifeChips}${chip((state.day.media || []).length > 0, `图${(state.day.media || []).length || ""}`)}</span><i class="rx-chev">▾</i></button>
            <div class="rx-drawer"><div class="rx-drawer-in"><div class="rx-more-stack">
              ${acc("leisure", "看过 / 玩过", leisureChips,
                `<div class="rx-ev-row"><label>剧名</label><input class="rx-chip-input rx-grow" id="rx-drama-title" placeholder="看了什么剧" value="${esc(lv.drama_title || "")}"/></div>
                 <div class="rx-ev-row"><label>剧评</label><input class="rx-chip-input rx-grow" id="rx-drama-note" placeholder="一句话点评" value="${esc(lv.drama_note || "")}"/></div>
                 <div class="rx-ev-row"><label>游戏</label><input class="rx-chip-input rx-grow" id="rx-game-title" placeholder="玩了什么" value="${esc(lv.game_title || "")}"/></div>
                 <p class="rx-hint" style="margin:0.35rem 0 0">时长记在「今日指标」；周历可沉淀到图谱</p>`)}
              ${acc("play", "牌局", chip(false, "记账"),
                `<div class="rx-ev-row"><label>玩法</label><input class="rx-chip-input" id="rx-play-game" placeholder="麻将/扑克" value="麻将"/></div>
                 <div class="rx-ev-row"><label>盈亏</label><input class="rx-chip-input" id="rx-play-net" type="number" step="1" placeholder="如 -200"/></div>
                 <div class="rx-ev-row"><label>同伴</label><input class="rx-chip-input rx-grow" id="rx-play-people" placeholder="角色名即可"/></div>
                 <div class="rx-ev-row"><label>备注</label><input class="rx-chip-input rx-grow" id="rx-play-note" placeholder="可选"/><button type="button" class="rx-save" id="rx-play-save">记一笔</button></div>`)}
              ${acc("media", "图片/视频", chip((state.day.media || []).length > 0, `${(state.day.media || []).length || 0} 条`),
                `<div class="rx-media-grid">${(state.day.media || []).map((mm) =>
                  mm.thumb && mm.kind === "image"
                    ? `<figure><img src="${esc(opts.base())}/api/rixin/thumb/${esc(mm.thumb)}" alt=""/><figcaption>${esc(mm.caption || "")}</figcaption></figure>`
                    : `<figure class="rx-media-vid">🎬 ${esc(mm.caption || mm.id)}</figure>`
                ).join("") || "<p class='rx-hint'>还没有附件</p>"}</div>
                 <div class="rx-ev-row"><label>添加</label><input type="file" id="rx-media-file" accept="image/*,video/*"/><button type="button" class="rx-save" id="rx-media-up">上传</button></div>`)}
              ${acc("money", "收支", moneyChips, moneyInner)}
              ${acc("metrics", "今日指标", metricChips, `<div class="rx-mlist">${mrows}</div>`)}
              ${acc("life", "起床 · 明天第一件事", lifeChips,
                `<div class="rx-ev-row"><label>起床</label><input class="rx-chip-input" id="rx-wake" type="time" value="${esc(m.wake || "")}"/></div>
                 <div class="rx-ev-row"><label>明日首事</label><input class="rx-chip-input rx-grow" id="rx-tomorrow" placeholder="明天第一件事" value="${esc(state.day.tomorrow || "")}"/></div>`)}
            </div></div></div>
          </div>
        </div>
      </div>`;
    }

    function peekHtml() {
      const d = state.day;
      if (!d || !d.in_plan) return "";
      const open = !!state.peekOpen;
      return `<div class="rx-peek-backdrop${open ? " show" : ""}" data-rx-peek-close aria-hidden="${open ? "false" : "true"}"></div>
        <aside class="rx-peek${open ? " open" : ""}" role="dialog" aria-modal="true" aria-label="今日回顾" ${open ? "" : "inert"}>
          <header class="rx-peek-head">
            <div>
              <strong>今日回顾</strong>
              <span>睡前 30 秒 · ${esc(d.label_date || "")}</span>
            </div>
            <button type="button" class="rx-peek-x" data-rx-peek-close title="关闭" aria-label="关闭">×</button>
          </header>
          <div class="rx-peek-scroll">${eveningHtml()}</div>
        </aside>`;
    }

    function todayHtml() {
      const d = state.day;
      if (!d) return `<div class="empty">加载中…</div>`;
      const byTrack = {};
      (d.todos || []).forEach((t) => {
        (byTrack[t.track] = byTrack[t.track] || []).push(t);
      });
      const tracksHtml = TRACKS.map((tr) => trackHtml(tr, byTrack[tr.id] || [])).join("");
      const emptyPlan = d.in_plan
        ? ""
        : `<div class="rx-empty">这一天不在 90 天计划内。<br/>去周历看看，或先打两个投递电话。</div>`;
      const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
      const due = reviewDue();
      const backToday =
        d.date !== todayIso()
          ? `<button type="button" class="rx-day-nav rx-today-btn" data-day-today title="回到今天">今</button>`
          : "";
      const seal = d.all_done
        ? `<div class="rx-seal-zone"><div class="rx-seal rx-seal-in">日新</div><div class="rx-seal-note">今日印已落 · 连续 ${(state.stats && state.stats.streak) || 1} 天</div></div>`
        : `<div class="rx-seal-zone"><div class="rx-seal ghost">待落印</div><div class="rx-seal-note">今日清单全部完成时，落下「日新」印</div></div>`;
      const reviewBtn = d.in_plan
        ? `<button type="button" class="rx-review-btn${due ? " due" : ""}${state.peekOpen ? " on" : ""}" data-rx-peek-open>${due ? "该写回顾了" : "写今日回顾"}</button>`
        : "";
      return `<div class="rx-page${state.peekOpen ? " peek-open" : ""}">
        <header class="rx-hero">
          <div class="rx-hero-top">
            <h2>日新</h2>
            <div class="rx-date">${backToday}<button type="button" class="rx-day-nav" data-day-nav="-1">‹</button>${esc(d.label_date)} · ${esc(d.label || "计划外")}<button type="button" class="rx-day-nav" data-day-nav="1">›</button>
              <button type="button" class="rx-share-btn" id="rx-share" title="生成朋友圈分享卡">分享</button></div>
          </div>
          ${statsStripHtml()}
        </header>
        <div class="rx-share-preview" id="rx-share-preview" hidden>
          <div class="rx-share-preview-bar">
            <span>朱砂日新 · 1320×2868</span>
            <button type="button" class="rx-save" id="rx-share-go">发到系统分享</button>
            <button type="button" class="rx-day-nav" id="rx-share-close" title="关闭">×</button>
          </div>
          <img alt="日新分享卡预览" id="rx-share-img"/>
        </div>
        ${tabsHtml()}
        <div class="rx-progress">
          <div class="rx-bar"><i style="width:${pct}%"></i></div>
          <span>今日 ${d.done} / ${d.total}</span>
          ${reviewBtn}
        </div>
        ${emptyPlan}
        <div class="rx-tracks">${tracksHtml}</div>
        ${seal}
        ${peekHtml()}
      </div>`;
    }

    /* ---------------- 周历页 ---------------- */

    function weekHtml() {
      const w = state.week;
      if (!w) return `<div class="empty">加载中…</div>`;
      const st = state.stats || {};
      const filter = state.weekTrackFilter;
      const cells = (w.days || [])
        .map((d) => {
          const dt = parseISO(d.date);
          const wd = WD_ZH[(dt.getDay() + 6) % 7];
          const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
          const mood = (d.metrics || {}).mood;
          const face = moodFace(mood);
          const ddot = dietDot((d.metrics || {}).diet_status);
          const tracksPresent = new Set((d.todos || []).map((t) => t.track).filter(Boolean));
          const hasFilter = !filter || tracksPresent.has(filter);
          const trackDots = TRACKS.map((tr) => {
            const on = tracksPresent.has(tr.id);
            return `<i class="rx-tdot ${tr.cls}${on ? " on" : ""}" title="${tr.zh}${on ? "" : "（无）"}"></i>`;
          }).join("");
          const cls = [
            "rx-wcell",
            d.date === w.today ? "is-today" : "",
            d.date === state.weekSel ? "is-sel" : "",
            d.all_done ? "is-full" : "",
            filter && !hasFilter ? "is-dim" : "",
            filter && hasFilter ? "is-hit" : "",
          ].filter(Boolean).join(" ");
          return `<button type="button" class="${cls}" data-week-day="${d.date}" title="单击选日 · 双击打开今日页">
            <span class="rx-wcell-wd">周${wd}</span>
            <strong>${dt.getDate()}</strong>
            <span class="rx-wcell-q">${d.done}/${d.total}${face ? `<em class="rx-wcell-mood">${face}</em>` : ""}${ddot ? `<em class="rx-wcell-diet">${ddot}</em>` : ""}</span>
            <span class="rx-wcell-tracks">${trackDots}</span>
            <span class="rx-wcell-bar"><i style="width:${pct}%"></i></span>
          </button>`;
        })
        .join("");
      const filterBar = `<div class="rx-week-filter">
        <button type="button" class="rx-wf${!filter ? " on" : ""}" data-week-filter="">全部</button>
        ${TRACKS.map(
          (tr) =>
            `<button type="button" class="rx-wf ${tr.cls}${filter === tr.id ? " on" : ""}" data-week-filter="${tr.id}">${tr.zh}</button>`
        ).join("")}
      </div>`;
      const sel = (w.days || []).find((d) => d.date === state.weekSel);
      let detail = "";
      if (sel) {
        const rows = (sel.todos || []).map((t) => itemHtml(t, sel.date)).join("");
        const goToday =
          sel.date !== todayIso()
            ? `<button type="button" class="rx-day-nav rx-today-btn" data-open-today="${esc(sel.date)}" title="在今日页打开这天">开</button>`
            : "";
        detail = `<section class="rx-track rx-week-detail${sel.all_done ? " all-done" : ""}">
          <header>
            <h3>${esc(sel.label_date)}</h3>
            <span class="rx-weight">${esc(sel.label || "")}</span>
            <span class="rx-quota">${sel.done} / ${sel.total}</span>
            ${goToday}
          </header>
          <ul class="rx-list">${rows || `<li class="rx-item"><span class="rx-title rx-notes">这一天没有计划任务</span></li>`}</ul>
          ${sel.meal ? mealHtml(sel.meal) : ""}
        </section>`;
      }
      const m = st.metrics || {};
      const net = (m.income || 0) - (m.expense || 0);
      let dietOk = 0, dietOver = 0, dietOut = 0;
      (w.days || []).forEach((d) => {
        const s = (d.metrics || {}).diet_status;
        if (s === "ok") dietOk += 1;
        else if (s === "over") dietOver += 1;
        else if (s === "out") dietOut += 1;
      });
      const dietLogged = dietOk + dietOver + dietOut;
      const dietRate = dietLogged ? Math.round((dietOk / dietLogged) * 100) : null;
      const summary = `<section class="rx-evening rx-week-sum">
        <h3>本周汇总 <span>${esc(w.monday)} → ${esc(w.sunday)}</span></h3>
        <div class="rx-sum">
          <div><strong>${st.todos ? Math.round((st.todos.rate || 0) * 100) : 0}<em>%</em></strong><span>完成率</span></div>
          <div><strong>${m.apply || 0}</strong><span>投递</span></div>
          <div><strong>${m.outreach || 0}</strong><span>触达</span></div>
          <div><strong>${m.interview || 0}</strong><span>面试</span></div>
          <div><strong>${m.learn_min || 0}<em>min</em></strong><span>学习</span></div>
          <div><strong>${m.speaking_min || 0}<em>min</em></strong><span>口语</span></div>
          <div><strong>${m.fitness_min || 0}<em>min</em></strong><span>运动</span></div>
          <div><strong>${net >= 0 ? "+" : ""}${net}</strong><span>收支净</span></div>
          <div><strong>${(st.cash && st.cash.runway_days) ?? "—"}<em>天</em></strong><span>跑道</span></div>
        </div>
        <div class="rx-diet-sum">饮食 ✅${dietOk} · ⚠️${dietOver} · ❌${dietOut}${dietRate != null ? ` · 执行率 ${dietRate}%` : " · 未记录"}</div>
        <div class="rx-money-week">花费 −${m.expense || 0} · 收入 +${m.income || 0} · 净 ${net >= 0 ? "+" : ""}${net}（明细见复盘草稿）</div>
        <div class="rx-play-sum" id="rx-play-sum">牌局加载中…</div>
        <div class="rx-ev-row"><button type="button" class="rx-save" id="rx-review-draft">生成周复盘草稿</button><span class="rx-hint">${esc(state.draftPath)}</span></div>
        <div class="rx-ev-row"><button type="button" class="rx-save" id="rx-leisure-deposit">沉淀本周剧/游戏到人生库</button><span class="rx-hint">${esc(state.leisureHint || "评价主挂 life · 卫星挂 film/game-catalog")}</span></div>
      </section>`;
      return `<div class="rx-page rx-week-page">
        <header class="rx-hero">
          <div class="rx-hero-top">
            <h2>周历</h2>
            <div class="rx-date"><button type="button" class="rx-day-nav" data-week-nav="-7">‹</button>${esc(w.monday.slice(5))} – ${esc(w.sunday.slice(5))}<button type="button" class="rx-day-nav" data-week-nav="7">›</button></div>
          </div>
          ${statsStripHtml()}
        </header>
        ${tabsHtml()}
        ${filterBar}
        <div class="rx-week-strip">${cells}</div>
        ${detail}
        ${summary}
      </div>`;
    }

    function renderHtml() {
      return state.view === "week" ? weekHtml() : todayHtml();
    }

    /* ---------------- 交互 ---------------- */

    function vibrate() {
      try {
        if (navigator.vibrate) navigator.vibrate(10);
      } catch (_) {
        /* ignore */
      }
    }

    async function toggleTodo(ds, tid, done) {
      vibrate();
      await api(opts.base(), `/api/rixin/todo`, {
        method: "POST",
        body: JSON.stringify({ date: ds, todo_id: tid, done }),
      });
      if (state.view === "week") {
        await Promise.all([loadWeek(state.anchor)]);
      } else {
        await loadDay(state.date);
      }
      softRerender();
    }

    /** 任意指标保存前冲刷表单，避免 softRerender 冲掉未点保存的剧名/剧评等 */
    function flushFormIntoBody(body, withText) {
      const metrics = body.metrics || (body.metrics = {});
      const dt = document.getElementById("rx-drama-title");
      const dn = document.getElementById("rx-drama-note");
      const gt = document.getElementById("rx-game-title");
      if (dt || dn || gt) {
        body.leisure = {
          drama_title: dt ? dt.value : "",
          drama_note: dn ? dn.value : "",
          game_title: gt ? gt.value : "",
        };
      }
      const dnote = document.getElementById("rx-diet-note");
      if (dnote) metrics.diet_note = dnote.value;
      if (withText) {
        const note = document.getElementById("rx-note");
        const tmr = document.getElementById("rx-tomorrow");
        const ms = document.getElementById("rx-note-ms");
        body.note = note ? note.value : undefined;
        body.tomorrow = tmr ? tmr.value : undefined;
        if (ms) {
          body.note_milestone =
            ms.tagName === "INPUT"
              ? !!ms.checked
              : ms.classList.contains("on") || ms.getAttribute("aria-pressed") === "true";
        }
      }
    }

    async function saveMetrics(patch, withText) {
      const body = { date: state.date, metrics: Object.assign({}, patch || {}) };
      flushFormIntoBody(body, !!withText);
      const res = await api(opts.base(), `/api/rixin/log`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (res.day) {
        state.day = res.day;
      } else if (state.day) {
        state.day.metrics = (res.log && res.log.metrics) || state.day.metrics;
        if (res.log && res.log.note != null) state.day.note = res.log.note;
        if (res.log && res.log.tomorrow != null) state.day.tomorrow = res.log.tomorrow;
        if (res.log && res.log.leisure) state.day.leisure = res.log.leisure;
      }
      state.savedHint = `已保存 ${new Date().toTimeString().slice(0, 5)}`;
    }

    function readExpenseRows(scope) {
      const rows = [];
      (scope || document).querySelectorAll("[data-exp-row]").forEach((row) => {
        const amtEl = row.querySelector("[data-exp-amt]");
        const catEl = row.querySelector("[data-exp-cat]");
        const noteEl = row.querySelector("[data-exp-note]");
        const raw = amtEl && amtEl.value !== "" ? Number(amtEl.value) : 0;
        rows.push({
          amount: Math.max(0, Math.round(Number.isFinite(raw) ? raw : 0)),
          cat: catEl ? catEl.value : "",
          note: noteEl ? noteEl.value : "",
        });
      });
      return rows;
    }

    function ensureMoneyPeekOpen() {
      state.peekOpen = true;
      state.eveningOpen = state.eveningOpen || {};
      state.eveningOpen.more = true;
      state.eveningOpen.money = true;
      try {
        localStorage.setItem(EVENING_OPEN_KEY, JSON.stringify(state.eveningOpen));
      } catch (_) {
        /* ignore */
      }
    }

    function forceAccOpen(acc) {
      if (!acc) return;
      acc.classList.add("open");
      const drawer = acc.querySelector(":scope > .rx-drawer");
      if (drawer) drawer.style.gridTemplateRows = "1fr";
    }

    /** 只刷新侧滑收支区；先改 DOM 再异步落盘，避免「点了没反应」 */
    function refreshMoneyPanel(root) {
      if (!root) return;
      ensureMoneyPeekOpen();
      capturePeekScroll(root);
      const m = (state.day && state.day.metrics) || {};
      const page = root.querySelector(".rx-page");
      if (page) page.classList.add("peek-open");
      const peek = root.querySelector(".rx-peek");
      const backdrop = root.querySelector(".rx-peek-backdrop");
      if (peek) {
        peek.classList.add("open");
        peek.removeAttribute("inert");
      }
      if (backdrop) {
        backdrop.classList.add("show");
        backdrop.setAttribute("aria-hidden", "false");
      }
      const reviewBtn = root.querySelector("[data-rx-peek-open]");
      if (reviewBtn) reviewBtn.classList.add("on");
      forceAccOpen(root.querySelector('.rx-acc[data-acc="more"]'));
      forceAccOpen(root.querySelector('.rx-acc[data-acc="money"]'));
      const moneyAcc = root.querySelector('.rx-acc[data-acc="money"]');
      const panel =
        (moneyAcc && moneyAcc.querySelector(".rx-drawer-in > div")) ||
        (moneyAcc && moneyAcc.querySelector(".rx-drawer-in"));
      if (panel) {
        if (panel.classList.contains("rx-drawer-in")) {
          panel.innerHTML = `<div>${moneyPanelInnerHtml(m)}</div>`;
        } else {
          panel.innerHTML = moneyPanelInnerHtml(m);
        }
      }
      if (moneyAcc) {
        const chipHost = moneyAcc.querySelector(".rx-acc-h .rx-acc-chips");
        if (chipHost) chipHost.innerHTML = moneyChipsHtml(m);
      }
      restorePeekScroll(root);
      requestAnimationFrame(() => {
        const lastAmt = root.querySelector(".rx-exp-list [data-exp-row]:last-child [data-exp-amt]");
        if (lastAmt) lastAmt.focus();
      });
    }

    function applyLocalExpenses(list) {
      if (!state.day) state.day = { metrics: {}, leisure: {} };
      state.day.metrics = Object.assign({}, state.day.metrics || {}, {
        expenses: list,
        expense: list.reduce((s, x) => s + (Number(x.amount) || 0), 0),
      });
    }

    async function persistExpenses(scope, list) {
      const expenses = list || readExpenseRows(scope);
      applyLocalExpenses(expenses);
      refreshMoneyPanel(scope);
      try {
        await saveMetrics({ expenses });
      } catch (err) {
        alert(String(err.message || err));
      }
    }

    /** 委托一次：加一笔/删除不依赖重绑 listener */
    function bindMoneyControls(root) {
      if (!root || root.dataset.rxMoneyBound === "1") return;
      root.dataset.rxMoneyBound = "1";
      root.addEventListener("click", (e) => {
        const addBtn = e.target.closest("[data-exp-add]");
        if (addBtn && root.contains(addBtn)) {
          e.preventDefault();
          e.stopPropagation();
          const list = readExpenseRows(root);
          list.push({ amount: 0, cat: "", note: "" });
          persistExpenses(root, list);
          return;
        }
        const delBtn = e.target.closest("[data-exp-del]");
        if (delBtn && root.contains(delBtn)) {
          e.preventDefault();
          e.stopPropagation();
          const row = delBtn.closest("[data-exp-row]");
          if (row) row.remove();
          persistExpenses(root);
        }
      });
      root.addEventListener("change", (e) => {
        const t = e.target;
        if (!t || !root.contains(t)) return;
        if (t.matches("[data-exp-amt],[data-exp-cat],[data-exp-note]")) {
          persistExpenses(root);
          return;
        }
        if (t.matches("[data-income-amt]")) {
          if (t.value === "") return;
          const n = Math.max(0, Math.round(Number(t.value) || 0));
          saveMetrics({ income: n })
            .then(() => refreshMoneyPanel(root))
            .catch((err) => alert(String(err.message || err)));
          return;
        }
        if (t.matches("[data-money-cat]")) {
          const kind = t.getAttribute("data-money-cat");
          saveMetrics({ [`${kind}_cat`]: t.value })
            .then(() => refreshMoneyPanel(root))
            .catch((err) => alert(String(err.message || err)));
        }
      });
      root.addEventListener(
        "blur",
        (e) => {
          const t = e.target;
          if (!t || !root.contains(t)) return;
          if (t.matches("[data-exp-amt],[data-exp-note]")) {
            persistExpenses(root);
            return;
          }
          if (t.matches("[data-money-note]")) {
            const kind = t.getAttribute("data-money-note");
            saveMetrics({ [`${kind}_note`]: t.value }).catch((err) =>
              alert(String(err.message || err))
            );
          }
          if (t.matches("[data-income-amt]") && t.value !== "") {
            const n = Math.max(0, Math.round(Number(t.value) || 0));
            saveMetrics({ income: n })
              .then(() => refreshMoneyPanel(root))
              .catch((err) => alert(String(err.message || err)));
          }
        },
        true
      );
    }

    function capturePeekScroll(rootEl) {
      if (!state.peekOpen) return;
      const sc = (rootEl && rootEl.querySelector && rootEl.querySelector(".rx-peek-scroll"))
        || document.querySelector(".rx-peek-scroll");
      if (sc) state.peekScrollTop = sc.scrollTop;
    }

    function restorePeekScroll(rootEl) {
      if (!state.peekOpen) return;
      const sc = rootEl && rootEl.querySelector && rootEl.querySelector(".rx-peek-scroll");
      if (!sc) return;
      const y = state.peekScrollTop || 0;
      sc.scrollTop = y;
      requestAnimationFrame(() => {
        sc.scrollTop = y;
      });
    }

    /** 侧滑打开时先记下滚动再重绘，避免步进器/饮食等操作弹回顶端 */
    function softRerender(rootEl) {
      capturePeekScroll(rootEl);
      opts.rerender();
    }

    function bind(root) {
      restorePeekScroll(root);
      root.querySelectorAll("[data-rx-todo]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-rx-todo");
          const nowDone = !btn.closest(".rx-item").classList.contains("done");
          try {
            await toggleTodo(state.date, id, nowDone);
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-rx-todo-sel]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-rx-todo-sel");
          const ds = btn.getAttribute("data-date");
          const nowDone = !btn.closest(".rx-item").classList.contains("done");
          try {
            await toggleTodo(ds, id, nowDone);
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-rx-node]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const nid = btn.getAttribute("data-rx-node");
          const gid = btn.getAttribute("data-rx-graph");
          if (opts.openGraphNode && nid) opts.openGraphNode(gid, nid);
        });
      });
      root.querySelectorAll("[data-rx-unit]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const uid = btn.getAttribute("data-rx-unit");
          if (opts.openUnit && uid) opts.openUnit(uid);
        });
      });
      root.querySelectorAll("[data-day-today]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await loadDay(todayIso());
          softRerender();
        });
      });
      root.querySelectorAll("[data-rx-tab]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const v = btn.getAttribute("data-rx-tab");
          if (v === "week") {
            state.view = "week";
            await loadWeek(state.anchor);
          } else {
            state.view = "today";
            await loadDay(state.date);
          }
          softRerender();
        });
      });
      root.querySelectorAll("[data-day-nav]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const n = Number(btn.getAttribute("data-day-nav"));
          await loadDay(addDays(state.date, n));
          softRerender();
        });
      });
      root.querySelectorAll("[data-week-nav]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const n = Number(btn.getAttribute("data-week-nav"));
          await loadWeek(addDays(state.anchor, n));
          softRerender();
        });
      });
      root.querySelectorAll("[data-week-day]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.weekSel = btn.getAttribute("data-week-day");
          softRerender();
        });
        btn.addEventListener("dblclick", async () => {
          const ds = btn.getAttribute("data-week-day");
          state.view = "today";
          await loadDay(ds);
          softRerender();
        });
      });
      root.querySelectorAll("[data-week-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const v = btn.getAttribute("data-week-filter") || "";
          state.weekTrackFilter = v || null;
          softRerender();
        });
      });
      root.querySelectorAll("[data-open-today]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const ds = btn.getAttribute("data-open-today");
          state.view = "today";
          await loadDay(ds);
          softRerender();
        });
      });
      const setPeek = (open) => {
        const next = !!open;
        if (next && !state.peekOpen) state.peekScrollTop = 0;
        if (!next) state.peekScrollTop = 0;
        state.peekOpen = next;
        opts.rerender();
      };
      root.querySelectorAll("[data-rx-peek-open]").forEach((btn) => {
        btn.addEventListener("click", () => setPeek(true));
      });
      root.querySelectorAll("[data-rx-peek-close]").forEach((el) => {
        el.addEventListener("click", (e) => {
          e.preventDefault();
          setPeek(false);
        });
      });
      root.querySelectorAll("[data-mood]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const v = Number(btn.getAttribute("data-mood"));
          root.querySelectorAll("[data-mood]").forEach((b) => b.classList.toggle("on", b === btn));
          try {
            await saveMetrics({ mood: v });
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-diet]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const v = btn.getAttribute("data-diet");
          try {
            await saveMetrics({ diet_status: v });
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      const dietNote = root.querySelector("#rx-diet-note");
      if (dietNote) {
        dietNote.addEventListener("change", async () => {
          try {
            await saveMetrics({ diet_note: dietNote.value });
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      /* TODO 摘要抽屉：点标题行展开，同轨手风琴互斥 */
      root.querySelectorAll(".rx-item.rx-x .rx-line").forEach((line) => {
        line.addEventListener("click", (e) => {
          if (e.target.closest("[data-rx-node],[data-rx-unit]")) return; // 抽屉内按钮不触发展收
          const li = line.closest(".rx-item");
          const track = li.closest(".rx-track");
          if (track) {
            track.querySelectorAll(".rx-item.open").forEach((o) => {
              if (o !== li) o.classList.remove("open");
            });
          }
          li.classList.toggle("open");
        });
      });
      /* 晚间手风琴：更多记录 ↔ 子项均可独立收起；状态记 localStorage */
      root.querySelectorAll(".rx-acc > .rx-acc-h").forEach((h) => {
        h.addEventListener("click", (e) => {
          e.stopPropagation();
          const acc = h.parentElement;
          if (!acc || !acc.classList.contains("rx-acc")) return;
          acc.classList.toggle("open");
          const id = acc.getAttribute("data-acc");
          if (id) {
            state.eveningOpen = state.eveningOpen || {};
            state.eveningOpen[id] = acc.classList.contains("open");
            try {
              localStorage.setItem(EVENING_OPEN_KEY, JSON.stringify(state.eveningOpen));
            } catch (_) {
              /* ignore */
            }
          }
        });
      });
      bindMoneyControls(root);
      /* 统计数字 count-up */
      const reduceMotion =
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.querySelectorAll("[data-count]").forEach((el) => {
        const target = Number(el.getAttribute("data-count"));
        if (!target || target <= 0 || reduceMotion) {
          el.textContent = String(target || 0);
          return;
        }
        const t0 = performance.now();
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / 600);
          el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      root.querySelectorAll("[data-metric]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const key = btn.getAttribute("data-metric");
          const dir = Number(btn.getAttribute("data-dir"));
          const def = METRIC_DEFS.find((d) => d.key === key);
          const cur = (state.day.metrics || {})[key] || 0;
          const next = Math.max(0, cur + dir * (def ? def.step : 1));
          try {
            await saveMetrics({ [key]: next });
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      const wake = root.querySelector("#rx-wake");
      if (wake) {
        wake.addEventListener("change", async () => {
          try {
            await saveMetrics({ wake: wake.value });
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const saveNote = root.querySelector("#rx-save-note");
      if (saveNote) {
        saveNote.addEventListener("click", async () => {
          try {
            await saveMetrics({}, true);
            const hint = root.querySelector("#rx-saved");
            if (hint) hint.textContent = state.savedHint;
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const msToggle = root.querySelector("#rx-note-ms");
      if (msToggle && msToggle.tagName === "BUTTON") {
        msToggle.addEventListener("click", () => {
          const on = !msToggle.classList.contains("on");
          msToggle.classList.toggle("on", on);
          msToggle.setAttribute("aria-pressed", on ? "true" : "false");
        });
      }
      root.querySelectorAll("[data-meal-teach]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          state.eveningOpen = state.eveningOpen || {};
          state.eveningOpen.meal = true;
          state.eveningOpen.mealTeach = true;
          if (state.view === "today") state.peekOpen = true;
          softRerender();
        });
      });
      const mealClose = root.querySelector("[data-meal-teach-close]");
      if (mealClose) {
        mealClose.addEventListener("click", (e) => {
          e.stopPropagation();
          state.eveningOpen = state.eveningOpen || {};
          state.eveningOpen.mealTeach = false;
          softRerender();
        });
      }
      const draft = root.querySelector("#rx-review-draft");
      if (draft) {
        draft.addEventListener("click", async () => {
          try {
            const res = await api(opts.base(), `/api/rixin/review-draft`, {
              method: "POST",
              body: JSON.stringify({ anchor: state.anchor }),
            });
            const alertN = (res.life_alerts && res.life_alerts.length) || 0;
            state.draftPath = alertN
              ? `已写草稿：${res.path} · ${alertN} 条人生对照提醒`
              : `已写草稿：${res.path}`;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const leisureDep = root.querySelector("#rx-leisure-deposit");
      if (leisureDep) {
        leisureDep.addEventListener("click", async () => {
          if (!confirm("将本周剧/游戏点评写入人生库（private），并挂到 life + film/game-catalog？")) return;
          try {
            const res = await api(opts.base(), `/api/rixin/leisure-deposit`, {
              method: "POST",
              body: JSON.stringify({ anchor: state.anchor }),
            });
            state.leisureHint = res.message || "完成";
            if (res.created && res.created.length) {
              state.leisureHint += " · " + res.created.map((c) => c.unit_id).join(", ");
            }
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const playSum = root.querySelector("#rx-play-sum");
      if (playSum) {
        api(opts.base(), `/api/rixin/play`)
          .then((res) => {
            const w = (res.stats && res.stats.week) || {};
            const mo = (res.stats && res.stats.month) || {};
            playSum.textContent = `牌局 本周 ${w.count || 0} 局净 ${w.net >= 0 ? "+" : ""}${w.net ?? 0} · 本月 ${mo.count || 0} 局净 ${mo.net >= 0 ? "+" : ""}${mo.net ?? 0}`;
          })
          .catch(() => {
            playSum.textContent = "牌局统计暂不可用";
          });
      }
      const playSave = root.querySelector("#rx-play-save");
      if (playSave) {
        playSave.addEventListener("click", async () => {
          const netEl = root.querySelector("#rx-play-net");
          const net = netEl ? Number(netEl.value) : NaN;
          if (!Number.isFinite(net)) {
            alert("请填写盈亏整数");
            return;
          }
          try {
            await api(opts.base(), `/api/rixin/play`, {
              method: "POST",
              body: JSON.stringify({
                date: state.date,
                game: (root.querySelector("#rx-play-game") || {}).value || "麻将",
                net,
                people: (root.querySelector("#rx-play-people") || {}).value || "",
                note: (root.querySelector("#rx-play-note") || {}).value || "",
              }),
            });
            state.savedHint = "牌局已记";
            if (netEl) netEl.value = "";
            alert("已记一笔牌局");
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const mediaUp = root.querySelector("#rx-media-up");
      if (mediaUp) {
        mediaUp.addEventListener("click", async () => {
          const input = root.querySelector("#rx-media-file");
          const file = input && input.files && input.files[0];
          if (!file) {
            alert("先选一张图或一段视频");
            return;
          }
          if (file.size > 8 * 1024 * 1024) {
            alert("请先压缩到 8MB 以内（原片旁路仍建议小于 25MB）");
            return;
          }
          try {
            const dataUrl = await new Promise((resolve, reject) => {
              const fr = new FileReader();
              fr.onload = () => resolve(fr.result);
              fr.onerror = reject;
              fr.readAsDataURL(file);
            });
            const res = await api(opts.base(), `/api/rixin/media`, {
              method: "POST",
              body: JSON.stringify({
                date: state.date,
                filename: file.name,
                mime: file.type,
                data_base64: dataUrl,
                caption: "",
              }),
            });
            if (res.day) state.day = res.day;
            state.savedHint = "媒体已上传";
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }

      function showSharePreview() {
        const Share = window.ChironRixinShare;
        if (!Share || !state.day) {
          alert("分享模块未加载");
          return;
        }
        const box = root.querySelector("#rx-share-preview");
        const img = root.querySelector("#rx-share-img");
        if (!box || !img) return;
        img.src = Share.previewDataUrl(state.day, state.stats);
        box.hidden = false;
      }
      const shareBtn = root.querySelector("#rx-share");
      if (shareBtn) {
        shareBtn.addEventListener("click", () => {
          try {
            showSharePreview();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const shareClose = root.querySelector("#rx-share-close");
      if (shareClose) {
        shareClose.addEventListener("click", () => {
          const box = root.querySelector("#rx-share-preview");
          if (box) box.hidden = true;
        });
      }
      const shareGo = root.querySelector("#rx-share-go");
      if (shareGo) {
        shareGo.addEventListener("click", async () => {
          const Share = window.ChironRixinShare;
          if (!Share || !state.day) return;
          try {
            const r = await Share.shareDay(state.day, state.stats);
            state.savedHint = r.mode === "share" ? "已打开系统分享" : "已下载 PNG";
            const hint = root.querySelector("#rx-saved");
            if (hint) hint.textContent = state.savedHint;
          } catch (err) {
            if (err && err.name === "AbortError") return;
            alert(String(err.message || err));
          }
        });
      }
    }

    function onKey(e) {
      const tag = e.target && e.target.tagName;
      if (e.key === "Escape" && state.peekOpen) {
        state.peekOpen = false;
        state.peekScrollTop = 0;
        opts.rerender();
        e.preventDefault();
        return;
      }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (state.view === "today" && state.date) {
        if (e.key === "ArrowLeft") {
          loadDay(addDays(state.date, -1)).then(() => softRerender());
        } else if (e.key === "ArrowRight") {
          loadDay(addDays(state.date, 1)).then(() => softRerender());
        }
      } else if (state.view === "week" && state.anchor) {
        if (e.key === "[") {
          loadWeek(addDays(state.anchor, -7)).then(() => softRerender());
        } else if (e.key === "]") {
          loadWeek(addDays(state.anchor, 7)).then(() => softRerender());
        }
      }
    }

    return {
      state,
      renderHtml,
      bind,
      onKey,
      async enterToday() {
        state.view = "today";
        await loadDay(state.date || undefined);
      },
      async enterWeek() {
        state.view = "week";
        await loadWeek(state.anchor || undefined);
      },
    };
  }

  window.ChironRixin = { createController };
})();
