/* Interview practice mode — category UX inspired by archived interview-quiz */
window.ChironQuiz = (() => {
  const QUIZ_CATS = [
    { id: "algorithm", label: "算法", group: "algo", hint: "数据结构与现场编码" },
    { id: "performance", label: "性能优化", group: "qa", hint: "启动 / 流畅度 / 包体" },
    { id: "ios", label: "iOS 基础", group: "qa", hint: "语言 · Runtime · 平台" },
    { id: "devops", label: "CI / 构建 / 混编", group: "qa", hint: "工程效能" },
    { id: "ai", label: "AI / Harness", group: "qa", hint: "LLM · Agent · Harness" },
    { id: "career", label: "开场 / 经历 / 行为", group: "qa", hint: "叙事与行为题" },
  ];

  const ALGO_SUBS = [
    { id: "algo-array", label: "数组" },
    { id: "algo-hash", label: "哈希" },
    { id: "algo-window", label: "滑动窗口" },
    { id: "algo-stack", label: "栈" },
    { id: "algo-list", label: "链表" },
    { id: "algo-tree", label: "树" },
    { id: "algo-graph", label: "图" },
    { id: "algo-bs", label: "二分" },
    { id: "algo-sort", label: "排序" },
    { id: "algo-greedy", label: "贪心" },
    { id: "algo-dp", label: "DP" },
  ];

  const LS_CATS = "chiron.quiz.cats.v1";
  const LS_ANSWERS = "chiron.quiz.answers.v1";
  const LS_STARRED = "chiron.quiz.starred.v1";
  const LS_REVIEWS = "chiron.quiz.reviews.v1";

  function loadJSON(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }

  function classify(u) {
    const f = u.facets || {};
    const stacks = f.stacks || [];
    const topics = f.topics || [];
    const algoSub = topics.find((t) => String(t).startsWith("algo-"));
    if (stacks.includes("algorithm") || algoSub) {
      return { cat: "algorithm", sub: algoSub || null };
    }
    if (topics.includes("performance")) return { cat: "performance", sub: null };
    if (stacks.includes("ops") || topics.includes("devops") || topics.includes("domain-20")) {
      return { cat: "devops", sub: null };
    }
    if (stacks.includes("career") || topics.includes("domain-10")) {
      return { cat: "career", sub: null };
    }
    if (
      stacks.includes("llm") ||
      stacks.includes("agent") ||
      topics.includes("domain-30") ||
      topics.includes("domain-60") ||
      topics.includes("harness")
    ) {
      return { cat: "ai", sub: null };
    }
    if (
      stacks.includes("ios") ||
      stacks.includes("swift") ||
      topics.includes("domain-40") ||
      topics.includes("runtime")
    ) {
      return { cat: "ios", sub: null };
    }
    return { cat: "ios", sub: null };
  }

  function interviewUnits(all) {
    return (all || []).filter((u) => ((u.facets || {}).kinds || []).includes("interview"));
  }

  function counts(units) {
    const map = {};
    QUIZ_CATS.forEach((c) => (map[c.id] = 0));
    const sub = {};
    ALGO_SUBS.forEach((c) => (sub[c.id] = 0));
    units.forEach((u) => {
      const { cat, sub: s } = classify(u);
      map[cat] = (map[cat] || 0) + 1;
      if (s) sub[s] = (sub[s] || 0) + 1;
    });
    return { map, sub };
  }

  function defaultSelected() {
    const saved = loadJSON(LS_CATS, null);
    if (Array.isArray(saved) && saved.length) return new Set(saved);
    return new Set(QUIZ_CATS.map((c) => c.id));
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function createController(ctx) {
    const state = {
      selected: defaultSelected(),
      algoExpand: true,
      search: "",
      unansweredOnly: false,
      starredOnly: false,
      filtered: [],
    };

    function answers() {
      return loadJSON(LS_ANSWERS, {});
    }
    function starred() {
      return loadJSON(LS_STARRED, {});
    }
    function reviews() {
      return loadJSON(LS_REVIEWS, {});
    }

    function persistCats() {
      saveJSON(LS_CATS, [...state.selected]);
    }

    function refreshFiltered() {
      const pool = interviewUnits(ctx.getUnits());
      const q = state.search.trim().toLowerCase();
      const ans = answers();
      const stars = starred();
      state.filtered = pool.filter((u) => {
        const { cat, sub } = classify(u);
        if (!state.selected.has(cat)) return false;
        if (q && !(u.title || "").toLowerCase().includes(q) && !(u.id || "").toLowerCase().includes(q)) {
          return false;
        }
        if (state.unansweredOnly && ans[u.id]) return false;
        if (state.starredOnly && !stars[u.id]) return false;
        void sub;
        return true;
      });
      const order = Object.fromEntries(QUIZ_CATS.map((c, i) => [c.id, i]));
      state.filtered.sort((a, b) => {
        const ca = classify(a).cat;
        const cb = classify(b).cat;
        if (order[ca] !== order[cb]) return (order[ca] ?? 99) - (order[cb] ?? 99);
        return (a.title || "").localeCompare(b.title || "", "zh");
      });
    }

    function firstUnanswered(preferCat) {
      refreshFiltered();
      const ans = answers();
      let pool = state.filtered;
      if (preferCat) {
        const focused = pool.filter((u) => classify(u).cat === preferCat);
        if (focused.length) pool = focused;
      }
      const open = pool.find((u) => !ans[u.id]);
      return open || pool[0] || null;
    }

    function openFirstUnanswered(preferCat) {
      const pick = firstUnanswered(preferCat);
      if (pick) ctx.openUnit(pick.id);
      else {
        ctx.clearUnit?.();
        renderAll();
      }
      return pick;
    }

    function navIndex() {
      refreshFiltered();
      const id = ctx.getCurrentId();
      return state.filtered.findIndex((u) => u.id === id);
    }

    function goRelative(delta) {
      refreshFiltered();
      if (!state.filtered.length) return null;
      let i = navIndex();
      if (i < 0) i = 0;
      else i = Math.max(0, Math.min(state.filtered.length - 1, i + delta));
      const pick = state.filtered[i];
      if (pick) ctx.openUnit(pick.id);
      return pick;
    }

    function navMeta() {
      refreshFiltered();
      const i = navIndex();
      return {
        index: i,
        total: state.filtered.length,
        hasPrev: i > 0,
        hasNext: i >= 0 && i < state.filtered.length - 1,
      };
    }

    function renderCats() {
      const el = document.getElementById("quiz-cats");
      if (!el) return;
      const pool = interviewUnits(ctx.getUnits());
      const { map, sub } = counts(pool);
      const parts = [];
      QUIZ_CATS.forEach((c) => {
        const checked = state.selected.has(c.id) ? "checked" : "";
        parts.push(`<label class="quiz-check">
          <input type="checkbox" data-qcat="${c.id}" ${checked}/>
          <span class="quiz-check-body">
            <strong>${esc(c.label)}</strong>
            <span class="muted">${esc(c.hint)} · ${map[c.id] || 0}</span>
          </span>
        </label>`);
        if (c.id === "algorithm" && state.algoExpand) {
          parts.push(`<div class="quiz-algo-subs">`);
          ALGO_SUBS.forEach((s) => {
            if (!sub[s.id]) return;
            parts.push(`<span class="quiz-sub-pill">${esc(s.label)} ${sub[s.id]}</span>`);
          });
          parts.push(`</div>`);
        }
      });
      el.innerHTML = parts.join("");
      el.querySelectorAll("[data-qcat]").forEach((input) => {
        input.addEventListener("change", () => {
          const id = input.getAttribute("data-qcat");
          const turningOn = input.checked;
          if (turningOn) state.selected.add(id);
          else state.selected.delete(id);
          persistCats();
          renderAll();
          if (turningOn) openFirstUnanswered(id);
          else if (state.selected.size) openFirstUnanswered(null);
        });
      });
    }

    function renderList() {
      const list = document.getElementById("quiz-list");
      const count = document.getElementById("quiz-count");
      const progressText = document.getElementById("quiz-progress-text");
      const progressBar = document.getElementById("quiz-progress-bar");
      if (!list) return;
      refreshFiltered();
      const ans = answers();
      const stars = starred();
      const pool = interviewUnits(ctx.getUnits());
      const answered = pool.filter((u) => ans[u.id]).length;
      if (count) count.textContent = String(state.filtered.length);
      if (progressText) progressText.textContent = `${answered} / ${pool.length}`;
      if (progressBar) {
        const pct = pool.length ? Math.round((answered / pool.length) * 100) : 0;
        progressBar.style.width = `${pct}%`;
      }
      const current = ctx.getCurrentId();
      list.innerHTML = state.filtered
        .map((u) => {
          const { cat } = classify(u);
          const label = QUIZ_CATS.find((c) => c.id === cat)?.label || cat;
          const done = ans[u.id] ? "done" : "";
          const star = stars[u.id] ? "star" : "";
          const active = current === u.id ? "active" : "";
          return `<li>
            <button type="button" class="quiz-li ${active} ${done} ${star}" data-qid="${esc(u.id)}">
              <span class="quiz-li-cat">${esc(label)}</span>
              <span class="quiz-li-title">${esc(u.title || u.id)}</span>
            </button>
          </li>`;
        })
        .join("");
      list.querySelectorAll("[data-qid]").forEach((btn) => {
        btn.addEventListener("click", () => ctx.openUnit(btn.getAttribute("data-qid")));
      });
    }

    function renderAll() {
      renderCats();
      renderList();
    }

    function bindChrome() {
      const all = document.getElementById("quiz-select-all");
      const clear = document.getElementById("quiz-clear-cats");
      const search = document.getElementById("quiz-search");
      const unanswered = document.getElementById("quiz-unanswered");
      const starredOnly = document.getElementById("quiz-starred");
      const exit = document.getElementById("btn-exit-practice");
      const random = document.getElementById("quiz-random");
      if (all) {
        all.onclick = () => {
          QUIZ_CATS.forEach((c) => state.selected.add(c.id));
          persistCats();
          renderAll();
          openFirstUnanswered(null);
        };
      }
      if (clear) {
        clear.onclick = () => {
          state.selected.clear();
          persistCats();
          renderAll();
          ctx.clearUnit?.();
        };
      }
      if (search) {
        search.value = state.search;
        search.oninput = () => {
          state.search = search.value;
          renderList();
        };
      }
      if (unanswered) {
        unanswered.checked = state.unansweredOnly;
        unanswered.onchange = () => {
          state.unansweredOnly = unanswered.checked;
          renderList();
        };
      }
      if (starredOnly) {
        starredOnly.checked = state.starredOnly;
        starredOnly.onchange = () => {
          state.starredOnly = starredOnly.checked;
          renderList();
        };
      }
      if (exit) exit.onclick = () => ctx.exitPractice();
      if (random) {
        random.onclick = () => {
          refreshFiltered();
          if (!state.filtered.length) return;
          const pick = state.filtered[Math.floor(Math.random() * state.filtered.length)];
          ctx.openUnit(pick.id);
        };
      }
    }

    function rememberAnswer(id, text) {
      const map = answers();
      if (!text || !String(text).trim()) delete map[id];
      else map[id] = text;
      saveJSON(LS_ANSWERS, map);
      renderList();
    }

    function toggleStar(id) {
      const map = starred();
      if (map[id]) delete map[id];
      else map[id] = true;
      saveJSON(LS_STARRED, map);
      renderList();
      return !!map[id];
    }

    function isStarred(id) {
      return !!starred()[id];
    }

    function getSavedAnswer(id) {
      return answers()[id] || "";
    }

    function getStoredReview(id) {
      const entry = reviews()[id];
      if (!entry || !entry.review) return null;
      return entry;
    }

    function setStoredReview(id, review, meta) {
      if (!id || !review) return;
      const map = reviews();
      map[id] = { review, meta: meta || null, savedAt: new Date().toISOString() };
      saveJSON(LS_REVIEWS, map);
    }

    function catLabel(u) {
      const { cat } = classify(u);
      return QUIZ_CATS.find((c) => c.id === cat)?.label || cat;
    }

    return {
      bindChrome,
      renderAll,
      rememberAnswer,
      toggleStar,
      isStarred,
      getSavedAnswer,
      getStoredReview,
      setStoredReview,
      catLabel,
      classify,
      QUIZ_CATS,
      openFirstUnanswered,
      goRelative,
      navMeta,
      refreshFiltered,
      getFiltered: () => {
        refreshFiltered();
        return state.filtered.slice();
      },
    };
  }

  return { createController, QUIZ_CATS, classify, interviewUnits };
})();
