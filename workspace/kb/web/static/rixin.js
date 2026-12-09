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
    { id: "betel_smoke", zh: "烟槟榔" },
    { id: "fun", zh: "娱乐" },
    { id: "transit", zh: "交通" },
    { id: "daily", zh: "日常生活品" },
    { id: "ai", zh: "AI订阅" },
    { id: "other", zh: "其他" },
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

  /** 摘要：转义后把 http(s) 链成可点链接，换行保留 */
  function notesHtml(s) {
    const raw = String(s ?? "");
    if (!raw) return "";
    const linked = esc(raw).replace(
      /https?:\/\/[^\s<&]+/g,
      (u) => `<a class="rx-note-link" href="${u}" target="_blank" rel="noopener">${u}</a>`
    );
    return linked.replace(/\n/g, "<br>");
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

  /* 与后端 rixin_today 一致：本地 06:00 前仍算前一日（深夜结算） */
  const DAY_ROLLOVER_HOUR = 6;

  function todayIso() {
    const dt = new Date();
    if (dt.getHours() < DAY_ROLLOVER_HOUR) {
      dt.setDate(dt.getDate() - 1);
    }
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  /** 下一执行周一（已是周一则取当天；日新 06:00 换日规则同 todayIso） */
  function nextMondayIso() {
    const parts = todayIso().split("-").map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const wd = dt.getDay(); // 0=Sun
    const add = wd === 1 ? 0 : wd === 0 ? 1 : (8 - wd);
    dt.setDate(dt.getDate() + add);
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
      review: null, // /api/rixin/review 结构化周复盘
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
      /* TODO 抽屉展开态：date → { todoId: true }；softRerender 后按此恢复，避免勾选/延后把抽屉合上 */
      todoOpen: {},
      manage: null, // /api/rixin/manage
    };

    function todoOpenMap(dateIso) {
      const ds = dateIso || (state.day && state.day.date) || state.date || "";
      if (!ds) return {};
      if (!state.todoOpen[ds]) state.todoOpen[ds] = {};
      return state.todoOpen[ds];
    }

    function setTodoOpen(dateIso, todoId, open, sameTrackIds) {
      const map = todoOpenMap(dateIso);
      if (open && Array.isArray(sameTrackIds)) {
        sameTrackIds.forEach((id) => {
          if (id !== todoId) delete map[id];
        });
      }
      if (open) map[todoId] = true;
      else delete map[todoId];
    }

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

    async function loadManage() {
      await loadWeek(state.anchor);
      const week = state.anchor || (state.week && state.week.monday) || "";
      const params = new URLSearchParams();
      if (week) params.set("week", week);
      if (state.manageSeries) params.set("series", state.manageSeries);
      const q = params.toString() ? `?${params}` : "";
      const manage = await api(opts.base(), `/api/rixin/manage${q}`);
      state.manage = manage;
      if (manage && manage.workbench && manage.workbench.selected) {
        state.manageSeries = manage.workbench.selected;
      }
      if (manage && manage.money && state.stats) state.stats.envelopes = manage.money;
    }

    async function loadWeek(anchorIso) {
      const q = anchorIso ? `?anchor=${encodeURIComponent(anchorIso)}` : "";
      const reviewQ = anchorIso
        ? `?anchor=${encodeURIComponent(anchorIso)}`
        : "";
      const [week, stats, review] = await Promise.all([
        api(opts.base(), `/api/rixin/week${q}`),
        api(opts.base(), `/api/rixin/stats?range=week${anchorIso ? `&anchor=${encodeURIComponent(anchorIso)}` : ""}`),
        api(opts.base(), `/api/rixin/review${reviewQ || (q || "")}`).catch(() => null),
      ]);
      state.week = week;
      state.stats = stats;
      state.review = review;
      state.anchor = week.monday;
      if (review && review.draft_path) state.draftPath = `草稿：${review.draft_path}`;
      if (!state.weekSel || state.weekSel < week.monday || state.weekSel > week.sunday) {
        state.weekSel =
          week.today >= week.monday && week.today <= week.sunday ? week.today : week.monday;
      }
    }

    function reviewPanelHtml() {
      const r = state.review;
      if (!r) {
        return `<section class="rx-evening rx-review-panel">
          <h3>周复盘</h3>
          <p class="rx-hint">加载复盘引擎中…</p>
        </section>`;
      }
      const qs = (r.questions || [])
        .map(
          (q) =>
            `<li class="rx-rq ${esc(q.severity || "info")}"><span class="rx-rq-tag">${
              q.severity === "crit" ? "必答" : q.severity === "warn" ? "注意" : "想一想"
            }</span>${esc(q.text)}</li>`
        )
        .join("");
      const wow = (r.wow || [])
        .slice(0, 6)
        .map((row) => `<span class="rx-wow-chip">${esc(row.text)}</span>`)
        .join("");
      const props = (r.proposals || [])
        .map((p) => {
          const disabled = p.applied ? " disabled" : "";
          const checked = p.applied ? " checked" : "";
          return `<label class="rx-prop${p.applied ? " applied" : ""}">
            <input type="checkbox" data-rx-prop="${esc(p.id)}"${checked}${disabled}/>
            <span><strong>${esc(p.title)}</strong><em>${esc(p.detail || "")}</em></span>
          </label>`;
        })
        .join("");
      const sf = r.self || {};
      return `<section class="rx-evening rx-review-panel">
        <h3>周复盘 <span>${esc(r.monday)} → ${esc(r.sunday)}</span></h3>
        <p class="rx-hint">规则引擎 · 无人确认不改 plan · 不做 LLM 建议</p>
        <details class="rx-rq-block">
          <summary>本周随手记（${(r.captures || []).length}）</summary>
          <ul>${(r.captures || []).map((row) => `<li><time>${esc(row.date)}</time> ${esc(row.text)} <small>${esc(row.id)}</small></li>`).join("")}</ul>
        </details>
        <div class="rx-rq-block">
          <h4>必答题</h4>
          <ul class="rx-rq-list">${qs || "<li class='rx-hint'>本周无触发</li>"}</ul>
        </div>
        <div class="rx-wow-block">
          <h4>相对上周</h4>
          <div class="rx-wow-row">${wow || "<span class='rx-hint'>暂无</span>"}</div>
        </div>
        <div class="rx-self-block">
          <h4>三段自评</h4>
          <label>本周最大进展<textarea id="rx-self-progress" rows="2" maxlength="800" placeholder="一句话">${esc(sf.progress || "")}</textarea></label>
          <label>卡点<textarea id="rx-self-blocker" rows="2" maxlength="800" placeholder="卡住的地方">${esc(sf.blocker || "")}</textarea></label>
          <label>下周调整<textarea id="rx-self-next" rows="2" maxlength="800" placeholder="作息 / 投递 / plan 强度">${esc(sf.next || "")}</textarea></label>
          <div class="rx-ev-row">
            <button type="button" class="rx-save" id="rx-self-save">保存自评</button>
            <span class="rx-hint" id="rx-self-hint"></span>
          </div>
        </div>
        <div class="rx-prop-block">
          <h4>可勾选提案</h4>
          ${props || "<p class='rx-hint'>本周无规则提案</p>"}
          ${(r.proposals || []).some((p) => !p.applied)
            ? `<div class="rx-ev-row"><button type="button" class="rx-save" id="rx-prop-apply">应用勾选（改 plan）</button><span class="rx-hint">须确认；可撤销需手动改回 yaml</span></div>`
            : ""}
        </div>
        <div class="rx-ev-row">
          <button type="button" class="rx-save" id="rx-review-draft">生成 Markdown 草稿</button>
          <span class="rx-hint">${esc(state.draftPath || r.draft_path || "")}</span>
        </div>
      </section>`;
    }

    /* ---------------- 今日页 ---------------- */

    function moneyEnv() {
      return (state.manage && state.manage.money)
        || (state.stats && state.stats.envelopes)
        || {};
    }

    /** 用钱横幅：账面（实际在手）为主；本周还能花 / 已花次之 */
    function moneyBannerHtml(place) {
      const env = moneyEnv();
      const budget = env.budget != null ? Number(env.budget) : 0;
      const budgetBase = env.budget_base != null ? Number(env.budget_base) : budget;
      const weekIncome = env.week_income != null ? Number(env.week_income) : 0;
      const spent = env.spent_sum != null ? Number(env.spent_sum) : 0;
      const left = env.week_remaining != null ? Number(env.week_remaining) : (budget ? budget - spent : null);
      const cash = env.cash_now != null ? Number(env.cash_now) : null;
      const weeks = env.runway_weeks;
      const tone = env.tone || (budget > 0 ? "ok" : "unset");
      const leftLabel = left == null ? "未设" : String(left);
      const cashLabel = cash == null ? "—" : String(cash);
      const incomeBit = weekIncome > 0 ? `含本周收入 +${weekIncome}` : "本周暂无记入收入";
      const runwayBit = weeks == null
        ? "先设本周限额才估跑道"
        : `按周设定 ${budgetBase || "—"}，约还能撑 ${weeks} 周`;
      const limitBit = budget > 0
        ? (weekIncome > 0
          ? `限额 ${budget} = 设定 ${budgetBase} + 收入 ${weekIncome}`
          : `限额 ${budget}`)
        : "限额未设";
      const goManage = place === "week"
        ? `<button type="button" class="ghost" data-rx-open-manage>去管理设置</button>`
        : "";
      return `<aside class="rx-money-banner tone-${esc(tone)}" role="status">
        <div class="rx-money-hero">
          <div class="rx-money-hero-main">
            <span class="rx-money-banner-k">账面 · 实际在手</span>
            <strong class="rx-money-cash">${esc(cashLabel)}</strong>
            <span class="rx-hint">${esc(incomeBit)}</span>
          </div>
          <div class="rx-money-hero-side">
            <span class="rx-hint">${esc(runwayBit)}</span>
          </div>
        </div>
        <div class="rx-money-weekbar">
          <div class="rx-money-weekbar-cell">
            <span class="rx-money-banner-k">本周还能花</span>
            <strong>${esc(leftLabel)}</strong>
            <span class="rx-hint">${esc(limitBit)}</span>
          </div>
          <div class="rx-money-weekbar-cell rx-money-weekbar-spent">
            <span class="rx-money-banner-k">本周已花</span>
            <strong>${esc(String(spent))}</strong>
          </div>
        </div>
        ${goManage}
      </aside>`;
    }

    /** 分类已花列表：大数字=已花；配=0 且花=0 隐藏 */
    function moneyCatsHtml(envelopes) {
      const rows = (envelopes || []).filter((e) => {
        const spent = Number(e.spent || 0);
        const alloc = Number(e.allocated || 0);
        return spent > 0 || alloc > 0;
      });
      if (!rows.length) {
        return `<p class="rx-hint rx-money-cats-empty">本周分类还没记账；去今日页记一笔，或点下方设置配额。</p>`;
      }
      return `<div class="rx-money-cats" role="list">
        ${rows
          .map((e) => {
            const spent = Number(e.spent || 0);
            const alloc = Number(e.allocated || 0);
            const rem = Number(e.remaining != null ? e.remaining : alloc - spent);
            const over = rem < 0;
            const subRight = over
              ? `配额 ${alloc} · <span class="rx-money-over">超 ${Math.abs(rem)}</span>`
              : `配额 ${alloc} · 剩 ${rem}`;
            return `<div class="rx-money-cat${over ? " is-over" : ""}" role="listitem">
              <span class="rx-money-cat-name">${esc(e.zh || e.id)}</span>
              <span class="rx-money-cat-spent">${esc(String(spent))}</span>
              <div class="rx-money-cat-sub"><span>已花</span><span>${subRight}</span></div>
            </div>`;
          })
          .join("")}
      </div>`;
    }

    function statsStripHtml() {
      const st = state.stats || {};
      const streak = st.streak ?? 0;
      const runway = st.cash && st.cash.runway_days != null ? st.cash.runway_days : null;
      const rate = st.todos ? Math.round((st.todos.rate || 0) * 100) : 0;
      const env = moneyEnv();
      const weeks = env.runway_weeks;
      return `<div class="rx-stats">
        <div class="rx-stat"><strong data-count="${streak}">0</strong><span>连续天数</span></div>
        <div class="rx-stat"><strong>${runway == null ? "—" : `<span data-count="${runway}">0</span><em>天</em>`}</strong><span>现金跑道</span></div>
        <div class="rx-stat"><strong>${weeks == null ? "—" : `<span data-count="${weeks}">0</span><em>周</em>`}</strong><span>按周还能撑</span></div>
        <div class="rx-stat"><strong><span data-count="${rate}">0</span><em>%</em></strong><span>本周完成</span></div>
      </div>`;
    }

    function tabsHtml() {
      const on = state.view === "week" ? "week" : "today";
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
      const ds = dateIso || (state.day && state.day.date) || "";
      const needWake = !!(t.is_wake && !t.done);
      const needDefer = !!(t.can_defer && !t.done && !t.deferred);
      const showDeferDone = !!t.deferred;
      const expandable = !!(
        t.node_blurb || t.notes || t.practice_path || t.is_wake || needDefer || showDeferDone || t.from_date || t.is_extra || t.skill_slid
      );
      const metaBits = [badge ? "" : kind, t.estimate_min ? `${t.estimate_min}min` : ""];
      if (t.is_extra) metaBits.push("临时");
      if (t.skill_slid) metaBits.push("续课");
      if (t.deferred) metaBits.push(t.skill_slide || t.defer_is_skill_slide ? "已顺延" : "已延后");
      else if (t.is_wake && t.done && t.wake_hit === false) metaBits.push("未达标");
      else if (t.is_wake && t.done && t.wake_hit) metaBits.push("达标");
      const meta = metaBits.filter(Boolean).join(" · ");
      const wakeBlock = t.is_wake
        ? `<div class="rx-todo-act">
            <div class="rx-ev-row"><label>实际起床</label>
              <input class="rx-chip-input rx-wake-actual" type="time" data-wake-tid="${esc(t.id)}" data-wake-date="${esc(ds)}" value="${esc(t.wake_actual || (state.day && state.day.metrics && state.day.metrics.wake) || t.wake_target || "")}"/>
              <button type="button" class="rx-save rx-wake-save" data-wake-tid="${esc(t.id)}" data-wake-date="${esc(ds)}">记下并完成</button>
            </div>
            <p class="rx-hint">目标 ${esc(t.wake_target || "12:00")} · 直勾圆圈=达标；填实际时间=未达标也算完成</p>
          </div>`
        : "";
      const deferBlock = needDefer
        ? `<div class="rx-todo-act">
            <button type="button" class="rx-defer-btn" data-rx-defer="${esc(t.id)}" data-date="${esc(ds)}" data-block-seal="${t.defer_would_block_seal ? "1" : "0"}" data-skill-slide="${t.defer_is_skill_slide ? "1" : "0"}">${t.defer_is_skill_slide ? "学习顺延" : "挪到明天"}</button>
            <p class="rx-hint">${
              t.defer_is_skill_slide
                ? "学习整轨顺延：明天续同一课，不叠新课"
                : t.defer_would_block_seal
                  ? "仍可挪到明天；再延将超额度，今日无法落印"
                  : "今日已处理；明日会出现「昨日延后」"
            }</p>
          </div>`
        : showDeferDone
          ? `<div class="rx-todo-act"><p class="rx-hint">${
              t.skill_slide || t.defer_is_skill_slide
                ? "学习已顺延 · 明天续同一课"
                : `已挪到 ${(t.defer_to || "明天").toString().slice(5) || "明天"}（第 ${t.defer_count || 1} 次）`
            }</p></div>`
          : t.defer_count >= 2 && !t.done && !t.deferred
            ? `<div class="rx-todo-act"><p class="rx-hint">已连延 2 次，请改日程或今天做完</p></div>`
            : "";
      const drawer = expandable
        ? `<div class="rx-drawer"><div class="rx-drawer-in">
            <div class="rx-card-sum">
              ${t.node_title ? `<div class="rx-sum-title">${esc(t.node_title)}${t.node_id ? ` <span class="rx-sum-path">${esc(t.node_id)}</span>` : ""}</div>` : ""}
              ${t.node_blurb ? `<div>${esc(t.node_blurb)}</div>` : ""}
              ${t.practice_path ? `<div class="rx-sum-path">练习 → ${esc(t.practice_path)}</div>` : ""}
              ${t.notes ? `<div class="rx-notes-body">${notesHtml(t.notes)}</div>` : ""}
              ${t.from_date ? `<div class="rx-hint">来自 ${esc(t.from_date)} 延后</div>` : ""}
              ${wakeBlock}
              ${deferBlock}
              ${t.is_extra ? `<div class="rx-todo-act"><button type="button" class="rx-extra-del" data-rx-extra-del="${esc(t.id)}" data-date="${esc(ds)}">删除临时项</button><p class="rx-hint">仅今日 log，compile 不会冲掉</p></div>` : ""}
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
      const mark = t.deferred ? "→" : t.done ? "✓" : "";
      const openMap = todoOpenMap(ds || (state.day && state.day.date));
      const isOpen = !!(expandable && openMap[t.id]);
      const liCls = [
        "rx-item",
        t.done ? "done" : "",
        t.deferred ? "deferred" : "",
        expandable ? "rx-x" : "",
        isOpen ? "open" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<li class="${liCls}" data-todo-id="${esc(t.id)}" data-todo-date="${esc(ds || (state.day && state.day.date) || "")}">
        <button type="button" class="rx-check" ${checkAttr} aria-label="${t.deferred ? "已延后" : "完成"}"${t.deferred ? " disabled" : ""}>${mark}</button>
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
      const handled = todos.filter((t) => t.handled || t.done || t.deferred).length;
      /* 必须包一层：map(fn) 会把 index 当第 2 参，truthy 后误渲轨道色点 */
      const items = todos.map((t) => itemHtml(t)).join("");
      return `<section class="rx-track ${track.cls}${handled === todos.length ? " all-done" : ""}">
        <header><i class="rx-dot"></i><h3>${track.zh}</h3><span class="rx-weight">${track.weight}</span><span class="rx-quota">${handled} / ${todos.length}</span></header>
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
      const h = new Date().getHours();
      /* 21:00 起至次日 06:00 前都算「该结算」窗口 */
      const inSettle = h >= 21 || h < DAY_ROLLOVER_HOUR;
      return !!(isToday && inSettle && m.mood == null);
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
      const sealOk = !!(d.seal_ok || d.all_done);
      const sealKind = d.seal_kind;
      const sealLabel =
        sealKind === "perfect"
          ? "日新 · 全勤"
          : sealKind === "accounted"
            ? `日新 · 有交代（延后 ${d.deferred_n || 0}）`
            : "日新";
      const defN = d.deferred_n || 0;
      const defLim = d.defer_limit != null ? d.defer_limit : null;
      const overDef = !!(d.defer_over_limit || (defLim != null && defN > defLim));
      const sealHint = sealOk
        ? `今日印已落 · 连续 ${(state.stats && state.stats.streak) || 1} 天${
            defLim != null ? ` · 延后 ${defN}/${defLim}` : ""
          }`
        : overDef
          ? `延后已超额度（${defN}/${defLim}）：仍可继续挪明天，但今日不能落印；起床须完成且清单全处理`
          : `每条完成或挪到明天，且起床已记、延后≤额度（${defLim != null ? defLim : "1/3"}）才落印`;
      const seal = sealOk
        ? `<div class="rx-seal-zone"><div class="rx-seal rx-seal-in" title="${esc(sealLabel)}">日新</div><div class="rx-seal-note">${esc(sealLabel)} · ${esc(sealHint)}</div></div>`
        : `<div class="rx-seal-zone"><div class="rx-seal ghost">待落印</div><div class="rx-seal-note">${esc(sealHint)}</div></div>`;
      const reviewBtn = d.in_plan
        ? `<button type="button" class="rx-review-btn${due ? " due" : ""}${state.peekOpen ? " on" : ""}" data-rx-peek-open>${due ? "该写回顾了" : "写今日回顾"}</button>`
        : "";
      const histBanner =
        d.date !== todayIso()
          ? `<div class="rx-hist-banner" role="status">补记历史日 · 改动写入 ${esc(d.date)}（非业务今日）</div>`
          : "";
      const slideBanner =
        d.skill_slide_days > 0 && d.skill_source_date
          ? `<div class="rx-hist-banner" role="status">学习已顺延 ${d.skill_slide_days} 天 · 今日课表对齐 ${esc(d.skill_source_date)}（不叠新课）</div>`
          : "";
      return `<div class="rx-page${state.peekOpen ? " peek-open" : ""}">
        <header class="rx-hero">
          <div class="rx-hero-top">
            <h2>日新</h2>
            <div class="rx-date">${backToday}<button type="button" class="rx-day-nav" data-day-nav="-1">‹</button>${esc(d.label_date)} · ${esc(d.label || "计划外")}<button type="button" class="rx-day-nav" data-day-nav="1">›</button>
              <button type="button" class="rx-share-btn" id="rx-share" title="生成朋友圈分享卡">分享</button></div>
          </div>
          ${histBanner}${slideBanner}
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
          <button type="button" class="rx-add-todo" data-rx-add-todo title="添加今日临时 TODO">+ TODO</button>
          <button type="button" class="rx-skill-skip" data-rx-skill-skip title="学习整轨顺延，明天续同一课">今天学不动</button>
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
        <div class="rx-money-week">花费 −${m.expense || 0} · 收入 +${m.income || 0} · 净 ${net >= 0 ? "+" : ""}${net}</div>
        <div class="rx-play-sum" id="rx-play-sum">牌局加载中…</div>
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
        ${moneyBannerHtml("week")}
        ${filterBar}
        <div class="rx-week-strip">${cells}</div>
        ${detail}
        <form id="rx-capture" class="rx-capture" autocomplete="off">
          <div class="rx-capture-head">
            <label for="rx-capture-text">周复盘 · 随手记</label>
            <span class="rx-hint">塞一句碎片，周日草稿会带上</span>
          </div>
          <textarea id="rx-capture-text" rows="3" maxlength="1000" required placeholder="这周值得带回复盘的事…"></textarea>
          <div class="rx-capture-foot">
            <p class="rx-hint">日课感受请用「今日 → 写今日回顾」</p>
            <div class="rx-capture-actions">
              <span class="rx-capture-status" role="status"></span>
              <button class="rx-save" type="submit">丢进本周素材</button>
            </div>
          </div>
        </form>
        ${reviewPanelHtml()}
        ${summary}
      </div>`;
    }

    function weekBodyHtml() {
      const w = state.week;
      if (!w) return `<p class="rx-hint">周览加载中…</p>`;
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
            !hasFilter ? "is-dim" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<button type="button" class="${cls}" data-week-day="${d.date}">
            <span class="rx-wd">${wd}</span>
            <strong>${dt.getDate()}</strong>
            <span class="rx-wp">${pct}%</span>
            <span class="rx-wdots">${trackDots}${face}${ddot}</span>
          </button>`;
        })
        .join("");
      const filterBar = `<div class="rx-week-filter">${TRACKS.map(
        (tr) =>
          `<button type="button" class="rx-chip${filter === tr.id ? " filled" : ""}" data-week-filter="${tr.id}">${tr.zh}</button>`
      ).join("")}<button type="button" class="rx-chip${!filter ? " filled" : ""}" data-week-filter="">全部</button></div>`;
      /* detail/summary/review 复用 weekHtml 内已有逻辑：简化为选中日提示 + 复盘 */
      const sel = state.weekSel || w.today;
      const day = (w.days || []).find((d) => d.date === sel);
      const detail = day
        ? `<section class="rx-mgmt-card"><h3>${esc(sel)} 预览 <button type="button" class="ghost" data-open-today="${esc(sel)}">打开今日</button></h3>
            <p class="rx-hint">${day.done || 0}/${day.total || 0} 完成 · 双击格子也可进今日</p></section>`
        : "";
      return `${filterBar}
        <div class="rx-week-navline"><button type="button" class="rx-day-nav" data-week-nav="-7">‹</button>
          <span>${esc((w.monday || "").slice(5))} – ${esc((w.sunday || "").slice(5))}</span>
          <button type="button" class="rx-day-nav" data-week-nav="7">›</button></div>
        <div class="rx-week-strip">${cells}</div>
        ${detail}
        ${reviewPanelHtml()}`;
    }


    function manageWeekStripHtml() {
      const w = state.week;
      if (!w) return `<p class="rx-hint">本周进度加载中…</p>`;
      const cells = (w.days || [])
        .map((d) => {
          const dt = parseISO(d.date);
          const wd = WD_ZH[(dt.getDay() + 6) % 7];
          const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
          const cls = [
            "rx-mgmt-wcell",
            d.date === w.today ? "is-today" : "",
            d.all_done ? "is-full" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<button type="button" class="${cls}" data-open-today="${d.date}" title="打开今日">
            <span>${wd}</span><strong>${dt.getDate()}</strong><em>${pct}%</em>
          </button>`;
        })
        .join("");
      return `<div class="rx-mgmt-wstrip">
        <div class="rx-week-navline">
          <button type="button" class="rx-day-nav" data-week-nav="-7">‹</button>
          <span>${esc((w.monday || "").slice(5))} – ${esc((w.sunday || "").slice(5))} · 只读</span>
          <button type="button" class="rx-day-nav" data-week-nav="7">›</button>
        </div>
        <div class="rx-mgmt-wrow">${cells}</div>
        <p class="rx-hint">完整周历与复盘在「今日 → 周历」</p>
      </div>`;
    }

    function manageHtml() {
      const m = state.manage || {};
      const sync = m.sync || {};
      const money = m.money || {};
      const dirty = !!sync.dirty;
      const calOn = !!m.calendar_enabled;
      const counts = sync.counts || {};
      const syncLabel = !calOn
        ? m.calendar_error || "本机日历工具未就绪"
        : dirty
          ? `待同步：+${counts.add || 0} ~${counts.update || 0} −${counts.delete || 0}`
          : sync.last_write
            ? `上次写入：${sync.last_write}`
            : `日历「${esc(m.calendar_name || "日新")}」已接入`;
      const registry = m.registry || [];
      const wb = m.workbench || {};
      const selected = state.manageSeries || wb.selected || (registry[0] && registry[0].id) || "";
      const chips = registry
        .map((s) => `<button type="button" class="rx-chip-btn ${s.id === selected ? "is-on" : ""}" data-mgmt-series="${esc(s.id)}">${esc(s.zh || s.id)}</button>`)
        .join("") + `<button type="button" class="rx-chip-btn is-add" data-mgmt-series-add>+ 新系列</button>`;
      const tasks = wb.tasks || [];
      const seriesMeta = wb.series || {};
      const pct = wb.total ? Math.round((100 * (wb.done || 0)) / wb.total) : 0;
      const winHint = wb.window_start
        ? `${esc((wb.window_start || "").slice(5))}–${esc((wb.window_end || "").slice(5))}`
        : "";
      const goalText = seriesMeta.goal || (m.series && m.series[selected] && m.series[selected].goal) || "";
      const graphId = seriesMeta.graph_id || (m.series && m.series[selected] && m.series[selected].graph_id) || "";
      const nodeId = seriesMeta.node_id || (m.series && m.series[selected] && m.series[selected].node_id) || "";
      const graphZh = seriesMeta.graph_zh || graphId || "知识图谱";
      const overviewHtml = `<div class="rx-series-overview">
          <div class="rx-series-overview-main">
            <span class="rx-series-kicker">系列总览</span>
            <p class="rx-series-goal">${esc(goalText || "还没写目标：点「改目标重梳」补一两句，说明这系列解决什么。")}</p>
          </div>
          <div class="rx-series-overview-acts">
            ${graphId
              ? `<button type="button" class="ghost" data-mgmt-open-graph data-gid="${esc(graphId)}" data-nid="${esc(nodeId)}">图谱 · ${esc(graphZh)}</button>`
              : `<span class="rx-hint">未挂钩图谱</span>`}
            <button type="button" class="ghost" data-mgmt-series-replan-deep>编辑目标</button>
          </div>
          <p class="rx-hint">拖拽步骤可改到目标日；⋯ 菜单里改期 / 改标题 / 删除 / 挪到下周一。</p>
        </div>`;
      const taskRows = tasks.length
        ? `<div class="rx-wb-list" data-mgmt-dnd-list>${tasks
            .map((task) => {
              if (task.habit) {
                return `<div class="rx-wb-task is-habit">
                  <span class="st is-habit">${esc(task.cadence || "每天")}</span>
                  <div class="rx-wb-body"><strong>${esc(task.title || "")}</strong>
                    <div class="rx-hint">下一次 ${esc(task.next_date || task.date || "")} · 窗口内 ${task.done_count || 0}/${task.instances || 0} 已勾 · 漏打不追债</div>
                  </div>
                </div>`;
              }
              const st = task.done ? "is-done" : task.drift ? "is-drift" : task.date === todayIso() ? "is-due" : "";
              const stLabel = task.done ? "完成" : task.drift ? "待改期" : task.date === todayIso() ? "今天" : (task.date || "").slice(5);
              const menu = task.done
                ? ""
                : `<div class="rx-menu">
                    <button type="button" class="ghost rx-menu-toggle" data-mgmt-menu-toggle aria-label="更多操作">⋯</button>
                    <div class="rx-menu-pop" hidden>
                      <button type="button" data-mgmt-plan-tomorrow="${esc(task.id)}">挪到下周一</button>
                      <button type="button" data-mgmt-plan-date="${esc(task.id)}" data-date="${esc(task.date || "")}">改到某天…</button>
                      <button type="button" data-mgmt-plan-title="${esc(task.id)}" data-title="${esc(task.title || "")}">改标题…</button>
                      <button type="button" class="is-danger" data-mgmt-plan-del="${esc(task.id)}">删除</button>
                    </div>
                  </div>`;
              return `<div class="rx-wb-task${task.done ? " is-done-row" : ""}" draggable="${task.done ? "false" : "true"}" data-mgmt-dnd-id="${esc(task.id)}" data-mgmt-dnd-date="${esc(task.date || "")}">
                <span class="rx-drag" title="拖到其他步骤上 = 改到那天" aria-hidden="true">⠿</span>
                <span class="st ${st}">${esc(stLabel)}</span>
                <div class="rx-wb-body"><strong>${esc(task.title || "")}</strong>
                  <div class="rx-hint">${esc(task.date || "")}${task.estimate_min ? ` · ${task.estimate_min}min` : ""}</div></div>
                ${menu}
              </div>`;
            })
            .join("")}</div>`
        : `<p class="rx-hint">此窗口还没有步骤。点「一键重新编排」出草案。</p>`;
      const moneyOpen = !!state.moneySheetOpen;
      const draft = state.seriesDraft;
      const draftHtml = draft
        ? `<div class="rx-draft">
            <h4>草案（${esc(draft.source || "")} · 未写入）</h4>
            ${(draft.tasks || [])
              .map(
                (task, idx) => `<label class="rx-draft-item">
                  <input type="checkbox" data-draft-idx="${idx}" ${task.selected === false ? "" : "checked"}/>
                  <span><strong>${esc(task.title || "")}</strong> · ${esc(task.date || "")} · ${task.estimate_min || 30}min</span>
                </label>`
              )
              .join("")}
            <p class="rx-hint">勾选后点采纳才写入计划；不会自动写日历。</p>
            <div class="rx-mgmt-acts">
              <button type="button" class="ghost" data-mgmt-draft-cancel>丢弃</button>
              <button type="button" class="rx-save" data-mgmt-draft-adopt>采纳所选</button>
            </div>
          </div>`
        : "";
      const seriesForm = state.seriesFormOpen
        ? `<div class="rx-money-sheet">
            <h4>${state.seriesFormMode === "replan" ? "重新梳理编排" : "+ 新系列"}</h4>
            <div class="rx-field"><label>系列名</label><input id="rx-series-name" value="${esc((state.seriesFormName || (wb.series && wb.series.zh) || ""))}"/></div>
            <div class="rx-field"><label>目标（一两句，可粘贴杂乱 TODO）</label><textarea id="rx-series-goal">${esc(state.seriesFormGoal || (wb.series && wb.series.goal) || "")}</textarea></div>
            <div class="rx-mgmt-acts">
              <button type="button" class="ghost" data-mgmt-series-form-cancel>取消</button>
              <button type="button" class="rx-save" data-mgmt-series-propose>分析并编排草案</button>
            </div>
            ${draftHtml}
          </div>`
        : draftHtml;
      const weekIncome = money.week_income != null ? Number(money.week_income) : 0;
      const budgetBase = money.budget_base != null ? Number(money.budget_base)
        : (money.budget != null ? Math.max(0, Number(money.budget) - weekIncome) : 0);
      const moneySheet = moneyOpen
        ? `<div class="rx-money-sheet">
            <h4>设置本周用钱</h4>
            <div class="rx-field"><label>账面（已到手，含本周收入）</label><input id="rx-money-cash" inputmode="numeric" value="${money.cash_now != null ? money.cash_now : 0}"/></div>
            <div class="rx-field"><label>本周设定限额（≤账面）</label><input id="rx-money-budget" inputmode="numeric" value="${budgetBase}"/></div>
            <p class="rx-money-hint">实际限额 = 设定 + 本周收入${weekIncome ? `（现 +${weekIncome} → ${budgetBase + weekIncome}）` : ""} · 信封合计 ≤ 设定限额 ≤ 账面</p>
            <div class="rx-env-grid">
              ${(money.envelopes || [])
                .map(
                  (e) => `<div class="rx-field"><label>${esc(e.zh)}</label>
                    <input data-rx-env="${esc(e.id)}" inputmode="numeric" value="${e.allocated || 0}"/></div>`
                )
                .join("")}
            </div>
            <div class="rx-mgmt-acts">
              <button type="button" class="ghost" data-mgmt-money-cancel>取消</button>
              <button type="button" class="rx-save" data-mgmt-money-save>保存</button>
            </div>
          </div>`
        : "";
      return `<div class="rx-page rx-manage-page">
        <header class="rx-hero">
          <div class="rx-hero-top"><h2>管理</h2>
            <span class="rx-date">周起 ${esc(m.week_start || (state.week && state.week.monday) || "")}</span>
          </div>
          ${statsStripHtml()}
        </header>
        <section class="rx-mgmt-sync">
          <b>${dirty ? "未写入日历" : calOn ? "已对齐" : "网页计划"}</b>
          <span class="rx-hint">${syncLabel}</span>
          <div class="rx-mgmt-acts">
            <button type="button" class="ghost" data-mgmt-cal-preview ${calOn ? "" : "disabled"}>预览差异</button>
            <button type="button" class="rx-save" data-mgmt-cal-write ${calOn && dirty ? "" : "disabled"}>写入日历</button>
            <button type="button" class="ghost" data-mgmt-cal-rebuild ${calOn ? "" : "disabled"}>清空并重建日历</button>
          </div>
        </section>
        <section class="rx-mgmt-money">
          ${moneyBannerHtml("manage")}
          <h3 class="rx-money-cats-title">本周分类已花</h3>
          ${moneyCatsHtml(money.envelopes)}
          ${(money.ai_month && money.ai_month.line) ? `<p class="rx-hint">${esc(money.ai_month.line)}（今日记账选「AI订阅」）</p>` : ""}
          <button type="button" class="ghost rx-money-setup-btn" data-mgmt-money-open>设置用钱</button>
          ${moneySheet}
        </section>
        <section>
          <h3 style="margin:0.85rem 0 0;font-size:0.95rem">系列工作台</h3>
          <div class="rx-series-chips">${chips}</div>
          <div class="rx-wb">
            <div class="rx-wb-head">
              <strong>${esc((wb.series && wb.series.zh) || selected || "系列")}</strong>
              <span class="rx-wb-prog">${winHint ? `路径 ${winHint} · ` : ""}${wb.done || 0}/${wb.total || 0} · 今日 ${wb.today_due || 0} · 待改期 ${wb.drift || 0}</span>
            </div>
            <div class="rx-wb-bar"><i style="width:${pct}%"></i></div>
            ${overviewHtml}
            <div class="rx-mgmt-acts">
              <button type="button" class="rx-save" data-mgmt-series-replan>一键重新编排</button>
              <button type="button" class="ghost" data-mgmt-series-drift ${wb.drift ? "" : "disabled"} title="把已过期未勾的步骤改到下周一">待改期→下周一</button>
            </div>
            ${taskRows}
            ${seriesForm}
          </div>
        </section>
        <section class="rx-mgmt-week">
          <h3 class="rx-mgmt-week-title">本周进度</h3>
          ${manageWeekStripHtml()}
        </section>
      </div>`;
    }

    function renderHtml() {
      if (state.view === "manage") return manageHtml();
      if (state.view === "week") return weekHtml();
      return todayHtml();
    }



    async function goTodayView(ds) {
      state.view = "today";
      if (typeof opts.setRixinView === "function") opts.setRixinView("today");
      await loadDay(ds || state.date || todayIso());
      softRerender();
    }

    /* ---------------- 交互 ---------------- */

    function vibrate() {
      try {
        if (navigator.vibrate) navigator.vibrate(10);
      } catch (_) {
        /* ignore */
      }
    }

    async function reloadAfterTodo() {
      if (state.view === "week") {
        await loadWeek(state.anchor);
      } else {
        await loadDay(state.date);
      }
      softRerender();
    }

    async function toggleTodo(ds, tid, done) {
      vibrate();
      await api(opts.base(), `/api/rixin/todo`, {
        method: "POST",
        body: JSON.stringify({ date: ds, todo_id: tid, done }),
      });
      await reloadAfterTodo();
    }

    async function saveWakeActual(ds, tid, wake) {
      vibrate();
      await api(opts.base(), `/api/rixin/wake`, {
        method: "POST",
        body: JSON.stringify({ date: ds, todo_id: tid, wake }),
      });
      await reloadAfterTodo();
    }

    async function deferTodo(ds, tid) {
      vibrate();
      await api(opts.base(), `/api/rixin/defer`, {
        method: "POST",
        body: JSON.stringify({ date: ds, todo_id: tid }),
      });
      await reloadAfterTodo();
    }

    async function skillSkipDay(ds) {
      vibrate();
      await api(opts.base(), `/api/rixin/skill-skip`, {
        method: "POST",
        body: JSON.stringify({ date: ds }),
      });
      await reloadAfterTodo();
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

    /** 仅加/删行时整段重绘；改金额/类别/备注只静默保存，避免抢走焦点 */
    function refreshMoneyPanel(root, { focusLastAmt } = {}) {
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
      syncMoneyChrome(root);
      restorePeekScroll(root);
      const capture = root.querySelector("#rx-capture");
      if (capture) {
        const input = capture.querySelector("textarea");
        const button = capture.querySelector('button[type="submit"]');
        const status = capture.querySelector("[role=status]");
        let requestId;
        let statusTimer;
        const setStatus = (msg) => {
          if (!status) return;
          status.textContent = msg || "";
          clearTimeout(statusTimer);
          if (msg) statusTimer = setTimeout(() => { status.textContent = ""; }, 2400);
        };
        input.addEventListener("input", () => {
          requestId = undefined;
          if (status && status.textContent) setStatus("");
        });
        capture.addEventListener("submit", async (event) => {
          event.preventDefault();
          const text = input.value.trim();
          if (!text || button.disabled) return;
          button.disabled = true;
          input.readOnly = true;
          setStatus("保存中…");
          try {
            requestId ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
              byte.toString(16).padStart(2, "0")
            ).join("");
            await api(opts.base(), "/api/rixin/capture", {
              method: "POST",
              body: JSON.stringify({ id: requestId, text }),
            });
            input.value = "";
            requestId = undefined;
            setStatus("已丢进本周素材");
            input.focus();
          } catch {
            setStatus("保存失败，请稍后重试");
          } finally {
            input.readOnly = false;
            button.disabled = false;
          }
        });
      }
      if (focusLastAmt) {
        requestAnimationFrame(() => {
          const lastAmt = root.querySelector(
            ".rx-exp-list [data-exp-row]:last-child [data-exp-amt]"
          );
          if (lastAmt) lastAmt.focus();
        });
      }
    }

    function syncMoneyChrome(root) {
      if (!root || !state.day) return;
      const m = state.day.metrics || {};
      const expLines = expenseLinesFromMetrics(m);
      const expTotal = expLines.reduce((s, x) => s + (Number(x.amount) || 0), 0);
      const expHead = root.querySelector("[data-money-expense] .rx-money-head strong");
      if (expHead) expHead.textContent = `合计 −${expTotal}`;
      const incHead = root.querySelector("[data-money-income] .rx-money-head strong");
      if (incHead) incHead.textContent = m.income != null ? `+${m.income}` : "";
      const moneyAcc = root.querySelector('.rx-acc[data-acc="money"]');
      if (moneyAcc) {
        const chipHost = moneyAcc.querySelector(".rx-acc-h .rx-acc-chips");
        if (chipHost) chipHost.innerHTML = moneyChipsHtml(m);
      }
    }

    function applyLocalExpenses(list) {
      if (!state.day) state.day = { metrics: {}, leisure: {} };
      state.day.metrics = Object.assign({}, state.day.metrics || {}, {
        expenses: list,
        expense: list.reduce((s, x) => s + (Number(x.amount) || 0), 0),
      });
    }

    async function persistExpenses(scope, list, { rebuild, focusLastAmt } = {}) {
      const expenses = list || readExpenseRows(scope);
      applyLocalExpenses(expenses);
      if (rebuild) refreshMoneyPanel(scope, { focusLastAmt: !!focusLastAmt });
      else syncMoneyChrome(scope);
      try {
        await saveMetrics({ expenses });
      } catch (err) {
        alert(String(err.message || err));
      }
    }

    /** 委托一次：加一笔/删除才重绘；字段变更只保存 */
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
          persistExpenses(root, list, { rebuild: true, focusLastAmt: true });
          return;
        }
        const delBtn = e.target.closest("[data-exp-del]");
        if (delBtn && root.contains(delBtn)) {
          e.preventDefault();
          e.stopPropagation();
          const row = delBtn.closest("[data-exp-row]");
          if (row) row.remove();
          persistExpenses(root, null, { rebuild: true });
        }
      });
      root.addEventListener("change", (e) => {
        const t = e.target;
        if (!t || !root.contains(t)) return;
        if (t.matches("[data-exp-amt],[data-exp-cat],[data-exp-note]")) {
          persistExpenses(root, null, { rebuild: false });
          return;
        }
        if (t.matches("[data-income-amt]")) {
          if (t.value === "") return;
          const n = Math.max(0, Math.round(Number(t.value) || 0));
          if (!state.day) state.day = { metrics: {} };
          state.day.metrics = Object.assign({}, state.day.metrics || {}, { income: n });
          syncMoneyChrome(root);
          saveMetrics({ income: n }).catch((err) => alert(String(err.message || err)));
          return;
        }
        if (t.matches("[data-money-cat]")) {
          const kind = t.getAttribute("data-money-cat");
          if (!state.day) state.day = { metrics: {} };
          state.day.metrics = Object.assign({}, state.day.metrics || {}, {
            [`${kind}_cat`]: t.value,
          });
          syncMoneyChrome(root);
          saveMetrics({ [`${kind}_cat`]: t.value }).catch((err) =>
            alert(String(err.message || err))
          );
        }
      });
      root.addEventListener(
        "blur",
        (e) => {
          const t = e.target;
          if (!t || !root.contains(t)) return;
          if (t.matches("[data-exp-amt],[data-exp-note]")) {
            persistExpenses(root, null, { rebuild: false });
            return;
          }
          if (t.matches("[data-money-note]")) {
            const kind = t.getAttribute("data-money-note");
            if (!state.day) state.day = { metrics: {} };
            state.day.metrics = Object.assign({}, state.day.metrics || {}, {
              [`${kind}_note`]: t.value,
            });
            saveMetrics({ [`${kind}_note`]: t.value }).catch((err) =>
              alert(String(err.message || err))
            );
          }
          if (t.matches("[data-income-amt]") && t.value !== "") {
            const n = Math.max(0, Math.round(Number(t.value) || 0));
            if (!state.day) state.day = { metrics: {} };
            state.day.metrics = Object.assign({}, state.day.metrics || {}, { income: n });
            syncMoneyChrome(root);
            saveMetrics({ income: n }).catch((err) => alert(String(err.message || err)));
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
      root.querySelectorAll("[data-rx-add-todo]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const title = prompt("今日临时 TODO 标题？");
          if (!title || !title.trim()) return;
          const track =
            prompt("轨道？job / gig / skill / admin / body（默认 admin）", "admin") || "admin";
          try {
            const res = await api(opts.base(), "/api/rixin/todo-add", {
              method: "POST",
              body: JSON.stringify({
                date: state.date,
                title: title.trim(),
                track: track.trim() || "admin",
                estimate_min: 30,
              }),
            });
            if (res.day) state.day = res.day;
            else await loadDay(state.date);
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-rx-extra-del]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (!confirm("删除这条临时 TODO？")) return;
          const id = btn.getAttribute("data-rx-extra-del");
          const ds = btn.getAttribute("data-date") || state.date;
          try {
            const res = await api(opts.base(), "/api/rixin/todo-remove", {
              method: "POST",
              body: JSON.stringify({ date: ds, todo_id: id }),
            });
            if (res.day) state.day = res.day;
            else await loadDay(ds);
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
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

      root.querySelectorAll("[data-mgmt-add]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const seriesId = btn.getAttribute("data-mgmt-add") || "";
          const title = prompt(seriesId ? "本周结果标题？" : "待办标题？");
          if (!title || !title.trim()) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/add", {
              method: "POST",
              body: JSON.stringify({
                title: title.trim(),
                series_id: seriesId || null,
              }),
            });
            state.manage = res.manage;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-abandon]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("放弃这条？")) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/reschedule", {
              method: "POST",
              body: JSON.stringify({
                item_id: btn.getAttribute("data-mgmt-abandon"),
                abandon: true,
              }),
            });
            state.manage = res.manage;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-date]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const dateS = prompt("日期 YYYY-MM-DD？", todayIso());
          if (!dateS) return;
          const timeS = prompt("时间 HH:MM（可空）", "14:00");
          try {
            const res = await api(opts.base(), "/api/rixin/manage/reschedule", {
              method: "POST",
              body: JSON.stringify({
                item_id: btn.getAttribute("data-mgmt-date"),
                date: dateS.trim(),
                time: (timeS || "").trim() || null,
              }),
            });
            state.manage = res.manage;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-step]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const step = prompt("一步可执行的动作？");
          if (!step || !step.trim()) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/step", {
              method: "POST",
              body: JSON.stringify({
                item_id: btn.getAttribute("data-mgmt-step"),
                step: step.trim(),
              }),
            });
            state.manage = res.manage;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-schedule]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const seriesId =
            prompt("排进哪个系列？income / body / learn / build", "income") ||
            "income";
          const dateS = prompt("日期 YYYY-MM-DD？", todayIso());
          try {
            const res = await api(opts.base(), "/api/rixin/manage/reschedule", {
              method: "POST",
              body: JSON.stringify({
                item_id: btn.getAttribute("data-mgmt-schedule"),
                series_id: seriesId.trim(),
                date: (dateS || "").trim() || null,
              }),
            });
            state.manage = res.manage;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-cal-preview]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const week = (state.manage && state.manage.week_start) || "";
            const res = await api(opts.base(), "/api/rixin/manage/calendar-preview", {
              method: "POST",
              body: JSON.stringify({ week: week || null }),
            });
            const p = res.preview || {};
            const c = p.counts || {};
            const lines = [
              `日历「${p.calendar || "日新"}」`,
              `新增 ${c.add || 0} · 更新 ${c.update || 0} · 删除 ${c.delete || 0}`,
            ];
            (p.adds || []).slice(0, 8).forEach((x) => lines.push(`+ ${x.title}`));
            (p.updates || []).slice(0, 4).forEach((x) => lines.push(`~ ${x.title}`));
            (p.deletes || []).slice(0, 4).forEach((x) => lines.push(`− ${x.title}`));
            if ((c.add || 0) + (c.update || 0) + (c.delete || 0) > 16) lines.push("…");
            alert(lines.join("\n"));
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-cal-write]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("写入本机苹果日历「日新」？可反复同步。")) return;
          try {
            const week = (state.manage && state.manage.week_start) || "";
            const res = await api(opts.base(), "/api/rixin/manage/calendar-write", {
              method: "POST",
              body: JSON.stringify({ week: week || null }),
            });
            state.manage = res.manage;
            const failed = (res.applied || []).filter((a) => !a.ok);
            if (failed.length) {
              alert(`部分失败 ${failed.length} 条：${failed[0].error || ""}`);
            }
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-mgmt-cal-rebuild]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("清空日历「日新」全部事件，再按当前计划重建（含提醒）？")) return;
          try {
            const week = (state.manage && state.manage.week_start) || "";
            const res = await api(opts.base(), "/api/rixin/manage/calendar-write", {
              method: "POST",
              body: JSON.stringify({ week: week || null, wipe: true }),
            });
            state.manage = res.manage;
            const ok = (res.applied || []).filter((a) => a.ok && a.op === "upsert").length;
            const wipe = (res.applied || []).find((a) => a.op === "wipe");
            alert(`已重建：写入 ${ok} 条${wipe && wipe.detail ? `（${wipe.detail}）` : ""}`);
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      // money sheet + dynamic series workbench
      root.querySelectorAll("[data-mgmt-money-open]").forEach((btn) => {
        btn.addEventListener("click", () => { state.moneySheetOpen = true; softRerender(); });
      });
      root.querySelectorAll("[data-mgmt-money-cancel]").forEach((btn) => {
        btn.addEventListener("click", () => { state.moneySheetOpen = false; softRerender(); });
      });
      root.querySelectorAll("[data-mgmt-money-save]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const onHand = Number((root.querySelector("#rx-money-cash") || {}).value || 0);
          const budget = Number((root.querySelector("#rx-money-budget") || {}).value || 0);
          const allocated = {};
          root.querySelectorAll("[data-rx-env]").forEach((inp) => {
            allocated[inp.getAttribute("data-rx-env")] = Number(inp.value || 0);
          });
          const sum = Object.values(allocated).reduce((a, b) => a + b, 0);
          if (budget > onHand) return alert(`本周设定限额 ${budget} 不能超过账面 ${onHand}`);
          if (sum > budget) return alert(`信封合计 ${sum} 不能超过本周设定限额 ${budget}`);
          const weekStart = (state.manage && state.manage.money && state.manage.money.week_start) || (state.manage && state.manage.week_start) || "";
          try {
            const res = await api(opts.base(), "/api/rixin/manage/money", {
              method: "POST",
              body: JSON.stringify({ week_start: weekStart || null, on_hand: onHand, budget, allocated }),
            });
            state.manage = res.manage;
            if (state.stats) state.stats.envelopes = res.envelopes;
            state.moneySheetOpen = false;
            softRerender();
            const tip = (res.envelopes && res.envelopes.runway_weeks_line) || "已保存本周用钱";
            alert(tip);
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-series]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          state.manageSeries = btn.getAttribute("data-mgmt-series");
          state.seriesFormOpen = false; state.seriesDraft = null;
          await loadManage(); softRerender();
        });
      });
      root.querySelectorAll("[data-mgmt-series-add]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.seriesFormOpen = true; state.seriesFormMode = "create";
          state.seriesFormName = ""; state.seriesFormGoal = ""; state.seriesDraft = null; softRerender();
        });
      });
      root.querySelectorAll("[data-mgmt-series-replan]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const wb = (state.manage && state.manage.workbench) || {};
          const name = (wb.series && wb.series.zh) || state.manageSeries || "";
          const goal = (wb.series && wb.series.goal) || "";
          try {
            const res = await api(opts.base(), "/api/rixin/manage/series-propose", {
              method: "POST",
              body: JSON.stringify({
                name, goal, mode: "replan", series_id: state.manageSeries,
              }),
            });
            state.seriesFormOpen = false;
            state.seriesFormMode = "replan";
            state.seriesDraft = res;
            softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-series-replan-deep]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const wb = (state.manage && state.manage.workbench) || {};
          state.seriesFormOpen = true; state.seriesFormMode = "replan";
          state.seriesFormName = (wb.series && wb.series.zh) || "";
          state.seriesFormGoal = (wb.series && wb.series.goal) || "";
          state.seriesDraft = null; softRerender();
        });
      });
      root.querySelectorAll("[data-mgmt-series-form-cancel]").forEach((btn) => {
        btn.addEventListener("click", () => { state.seriesFormOpen = false; state.seriesDraft = null; softRerender(); });
      });
      root.querySelectorAll("[data-mgmt-series-propose]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const name = ((root.querySelector("#rx-series-name") || {}).value || "").trim();
          const goal = ((root.querySelector("#rx-series-goal") || {}).value || "").trim();
          if (!name) return alert("先填系列名");
          const mode = state.seriesFormMode === "replan" ? "replan" : "create";
          try {
            const draft = await api(opts.base(), "/api/rixin/manage/series-propose", {
              method: "POST",
              body: JSON.stringify({ name, goal, mode, series_id: mode === "replan" ? state.manageSeries : null }),
            });
            state.seriesDraft = draft; state.seriesFormName = name; state.seriesFormGoal = goal; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-draft-cancel]").forEach((btn) => {
        btn.addEventListener("click", () => { state.seriesDraft = null; softRerender(); });
      });
      root.querySelectorAll("[data-mgmt-draft-adopt]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const draft = state.seriesDraft; if (!draft) return;
          const tasks = (draft.tasks || []).map((task, idx) => {
            const box = root.querySelector(`[data-draft-idx="${idx}"]`);
            return Object.assign({}, task, { selected: !!(box && box.checked) });
          });
          try {
            const res = await api(opts.base(), "/api/rixin/manage/series-adopt", {
              method: "POST",
              body: JSON.stringify({
                name: draft.name || state.seriesFormName || "",
                goal: draft.goal || state.seriesFormGoal || "",
                series_id: draft.series_id || (state.seriesFormMode === "replan" ? state.manageSeries : null),
                tasks,
                replace_unfinished: state.seriesFormMode === "replan",
              }),
            });
            state.manage = res.manage;
            if (res.manage && res.manage.workbench) state.manageSeries = res.manage.workbench.selected;
            state.seriesFormOpen = false; state.seriesDraft = null; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-series-drift]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const mon = nextMondayIso();
          if (!confirm(`把本系列所有已过期、还没勾的步骤，挪到下周一（${mon}）？`)) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/plan-reschedule", {
              method: "POST",
              body: JSON.stringify({ batch_drift: true, series_id: state.manageSeries, date: mon }),
            });
            state.manage = res.manage; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-menu-toggle]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const pop = btn.parentElement && btn.parentElement.querySelector(".rx-menu-pop");
          const open = pop && !pop.hasAttribute("hidden");
          root.querySelectorAll(".rx-menu-pop").forEach((p) => p.setAttribute("hidden", ""));
          if (pop && !open) pop.removeAttribute("hidden");
        });
      });
      root.addEventListener("click", () => {
        root.querySelectorAll(".rx-menu-pop").forEach((p) => p.setAttribute("hidden", ""));
      });
      root.querySelectorAll("[data-mgmt-open-graph]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const gid = btn.getAttribute("data-gid");
          const nid = btn.getAttribute("data-nid") || "";
          if (!gid) return;
          if (typeof opts.openGraphNode === "function") opts.openGraphNode(gid, nid || null);
          else alert(`请打开图谱 ${gid}`);
        });
      });
      /* 拖拽：放到另一条步骤上 = 改到那一天 */
      let dragId = null;
      root.querySelectorAll("[data-mgmt-dnd-id]").forEach((row) => {
        row.addEventListener("dragstart", (e) => {
          dragId = row.getAttribute("data-mgmt-dnd-id");
          row.classList.add("is-dragging");
          try { e.dataTransfer.setData("text/plain", dragId); e.dataTransfer.effectAllowed = "move"; } catch (_) {}
        });
        row.addEventListener("dragend", () => {
          dragId = null;
          root.querySelectorAll(".rx-wb-task").forEach((el) => el.classList.remove("is-dragging", "is-drop-target"));
        });
        row.addEventListener("dragover", (e) => {
          if (!dragId || dragId === row.getAttribute("data-mgmt-dnd-id")) return;
          e.preventDefault();
          row.classList.add("is-drop-target");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-drop-target"));
        row.addEventListener("drop", async (e) => {
          e.preventDefault();
          row.classList.remove("is-drop-target");
          const targetDate = row.getAttribute("data-mgmt-dnd-date");
          const srcId = dragId || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
          if (!srcId || !targetDate || srcId === row.getAttribute("data-mgmt-dnd-id")) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/plan-reschedule", {
              method: "POST",
              body: JSON.stringify({ todo_id: srcId, date: targetDate }),
            });
            state.manage = res.manage; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-plan-tomorrow]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const iso = nextMondayIso();
          try {
            const res = await api(opts.base(), "/api/rixin/manage/plan-reschedule", {
              method: "POST", body: JSON.stringify({ todo_id: btn.getAttribute("data-mgmt-plan-tomorrow"), date: iso }),
            });
            state.manage = res.manage; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-plan-date]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const dateS = prompt("改到哪一天？YYYY-MM-DD", btn.getAttribute("data-date") || todayIso());
          if (!dateS) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/plan-reschedule", {
              method: "POST", body: JSON.stringify({ todo_id: btn.getAttribute("data-mgmt-plan-date"), date: dateS.trim() }),
            });
            state.manage = res.manage; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-plan-title]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const title = prompt("新标题", btn.getAttribute("data-title") || "");
          if (title == null) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/plan-edit", {
              method: "POST",
              body: JSON.stringify({ todo_id: btn.getAttribute("data-mgmt-plan-title"), title: title.trim() }),
            });
            state.manage = res.manage; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-mgmt-plan-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("从计划删除这一步？")) return;
          try {
            const res = await api(opts.base(), "/api/rixin/manage/plan-delete", {
              method: "POST",
              body: JSON.stringify({ todo_id: btn.getAttribute("data-mgmt-plan-del") }),
            });
            state.manage = res.manage; softRerender();
          } catch (err) { alert(String(err.message || err)); }
        });
      });
      root.querySelectorAll("[data-rx-open-manage]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (typeof opts.setRixinView === "function") opts.setRixinView("manage");
          state.view = "manage";
          await loadManage();
          softRerender();
        });
      });
      root.querySelectorAll("[data-rx-tab]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const v = btn.getAttribute("data-rx-tab");
          /* 页内今日|周历都属于侧栏「今日」 */
          if (typeof opts.setRixinView === "function") opts.setRixinView("today");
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
          state.anchor = addDays(state.anchor, n);
          if (state.view === "manage") await loadManage();
          else await loadWeek(state.anchor);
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
          await goTodayView(ds);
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
          await goTodayView(btn.getAttribute("data-open-today"));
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
      /* TODO 摘要抽屉：点标题行展开，同轨手风琴互斥；展开态进 state.todoOpen，softRerender 后恢复 */
      root.querySelectorAll(".rx-item.rx-x .rx-line").forEach((line) => {
        line.addEventListener("click", (e) => {
          if (e.target.closest("[data-rx-node],[data-rx-unit],.rx-todo-act,.rx-wake-actual,.rx-defer-btn,.rx-wake-save,.rx-extra-del")) return;
          const li = line.closest(".rx-item");
          const tid = li.getAttribute("data-todo-id");
          const ds = li.getAttribute("data-todo-date") || state.date;
          const track = li.closest(".rx-track");
          const siblings = track
            ? [...track.querySelectorAll(".rx-item.rx-x")].map((n) => n.getAttribute("data-todo-id")).filter(Boolean)
            : [];
          if (track) {
            track.querySelectorAll(".rx-item.open").forEach((o) => {
              if (o !== li) {
                o.classList.remove("open");
                const oid = o.getAttribute("data-todo-id");
                if (oid) setTodoOpen(ds, oid, false);
              }
            });
          }
          const nextOpen = !li.classList.contains("open");
          li.classList.toggle("open", nextOpen);
          if (tid) setTodoOpen(ds, tid, nextOpen, siblings);
        });
      });
      root.querySelectorAll(".rx-wake-save").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const tid = btn.getAttribute("data-wake-tid");
          const ds = btn.getAttribute("data-wake-date") || state.date;
          const inp = btn.closest(".rx-todo-act")?.querySelector(".rx-wake-actual");
          const wake = inp && inp.value;
          if (!wake) {
            alert("请先填实际起床时间");
            return;
          }
          try {
            await saveWakeActual(ds, tid, wake);
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-rx-defer]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const tid = btn.getAttribute("data-rx-defer");
          const ds = btn.getAttribute("data-date") || state.date;
          const blockSeal = btn.getAttribute("data-block-seal") === "1";
          const skillSlide = btn.getAttribute("data-skill-slide") === "1";
          const msg = skillSlide
            ? "学习整轨顺延？明天续同一课，不会叠新课。"
            : blockSeal
              ? "挪到明天？明日会出现「昨日延后」。注意：再延将超额度，今日无法落印。"
              : "挪到明天？今日算已处理，明日会出现「昨日延后」。";
          if (!confirm(msg)) return;
          try {
            await deferTodo(ds, tid);
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      });
      root.querySelectorAll("[data-rx-skill-skip]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const ds = (state.day && state.day.date) || state.date;
          if (!confirm("今天学不动？学习整轨顺延，明天续同一课，行政/求职不动。")) return;
          try {
            await skillSkipDay(ds);
          } catch (err) {
            alert(String(err.message || err));
          }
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
            state.review = res;
            softRerender();
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const selfSave = root.querySelector("#rx-self-save");
      if (selfSave) {
        selfSave.addEventListener("click", async () => {
          try {
            const res = await api(opts.base(), `/api/rixin/review-self`, {
              method: "POST",
              body: JSON.stringify({
                anchor: state.anchor,
                progress: (root.querySelector("#rx-self-progress") || {}).value || "",
                blocker: (root.querySelector("#rx-self-blocker") || {}).value || "",
                next: (root.querySelector("#rx-self-next") || {}).value || "",
              }),
            });
            state.review = res.review || state.review;
            const hint = root.querySelector("#rx-self-hint");
            if (hint) hint.textContent = "已保存";
          } catch (err) {
            alert(String(err.message || err));
          }
        });
      }
      const propApply = root.querySelector("#rx-prop-apply");
      if (propApply) {
        propApply.addEventListener("click", async () => {
          const ids = [...root.querySelectorAll("[data-rx-prop]:checked:not(:disabled)")].map((el) =>
            el.getAttribute("data-rx-prop")
          );
          if (!ids.length) {
            alert("请先勾选要应用的提案");
            return;
          }
          if (!confirm(`确认应用 ${ids.length} 条提案？会改写 plan.yaml（起床时刻 / 降频 notes）。`)) return;
          try {
            const res = await api(opts.base(), `/api/rixin/review-apply`, {
              method: "POST",
              body: JSON.stringify({ anchor: state.anchor, proposal_ids: ids }),
            });
            state.review = res.review || state.review;
            const fails = ((res.review && res.review.apply_results) || []).filter((x) => !x.ok);
            if (fails.length) alert("部分失败：" + fails.map((f) => f.error || f.id).join("；"));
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
        /* 兼容：周历只在今日页内，侧栏「今日」下打开周历 Tab */
        state.view = "week";
        await loadWeek(state.anchor || undefined);
      },
      async enterManage() {
        state.view = "manage";
        await loadManage();
      },
    };
  }

  window.ChironRixin = { createController };
})();
