(() => {
  const DIMS = [
    { id: "projects", label: "项目", hint: "按所属项目" },
    { id: "stacks", label: "技术栈", hint: "按技术域 · 可进图谱" },
    { id: "topics", label: "主题", hint: "受控标签（非图谱）" },
    { id: "kinds", label: "形态", hint: "卡片 / 面试 / 长文" },
  ];
  const LS_KEY = "chiron.sidebarCollapsed";
  /** 含 Safari「请求桌面网站」：CSS 视口常 >860，改用触控 + 短边判断 */
  function isMobileShell() {
    if (window.matchMedia("(max-width: 860px)").matches) return true;
    const coarse =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    const touch = (navigator.maxTouchPoints || 0) > 1;
    const shortSide = Math.min(screen.width || 0, screen.height || 0);
    // 手机「添加到桌面」独立窗口：短边触控仍走抽屉；宽屏 Mac 安装窗保持桌面栅格
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (standalone && (coarse || touch) && shortSide > 0 && shortSide <= 920) return true;
    return (coarse || touch) && shortSide > 0 && shortSide <= 920;
  }
  /** 手机：进功能页后收起侧栏，露出主区；桌面：侧栏收起时再展开 */
  function revealMainAfterNav() {
    if (isMobileShell()) setSidebarCollapsed(true);
    else if (state.sidebarCollapsed) setSidebarCollapsed(false);
  }
  const LS_GRAPH_VIEW = "chiron.graphView";
  const LS_THEME = "chiron.ui.theme";
  const THEMES = [
    { id: "chronicle", label: "编年", blurb: "默认森金" },
    { id: "v1", label: "清爽", blurb: "浅色阅读" },
    { id: "dark", label: "暗黑", blurb: "深色阅读" },
    { id: "eye", label: "护眼", blurb: "低蓝光暖绿" },
    { id: "v2", label: "极客", blurb: "深色等宽" },
    { id: "v3", label: "编辑部", blurb: "纸感衬线" },
    { id: "study", label: "书房", blurb: "奶油纸 × 森绿" },
    { id: "sepia", label: "羊皮纸", blurb: "Kindle 暖褐" },
    { id: "solar", label: "日光", blurb: "Solarized Light" },
    { id: "nord", label: "极光", blurb: "Nord 冷灰蓝" },
    { id: "ink", label: "墨夜", blurb: "温润夜间阅读" },
  ];
  const THEME_IDS = new Set(THEMES.map((t) => t.id));

  const state = {
    units: [],
    byFacet: {},
    taxonomy: {},
    recent: [],
    graphs: null,
    graphId: null,
    graphPath: [],
    graphExpanded: {},
    graphCollapsed: {},
    graphViewMode: localStorage.getItem(LS_GRAPH_VIEW) === "tree" ? "tree" : "mindmap",
    pickingDim: null,
    pickingGraphs: false,
    filters: { projects: null, stacks: null, topics: null, kinds: null },
    unitId: null,
    unitDetail: null,
    q: "",
    searchResult: null,
    searchLoading: false,
    base: "",
    // 触控壳始终先收起侧栏（含桌面站 spoof；否则主区被挤没且像点不动）
    sidebarCollapsed: (() => {
      if (typeof window !== "undefined" && isMobileShell()) return true;
      const v = localStorage.getItem(LS_KEY);
      if (v === "1") return true;
      if (v === "0") return false;
      return false;
    })(),
    practiceMode: false,
    settingsMode: false,
    rixinMode: false,
    rixinView: "today",
    theme: "chronicle",
    /* 打开知识点前的页面。hash 用 replaceState，浏览器后退回不到上一页。 */
    navStack: [],
  };

  let rixinCtrl = null;

  function readStoredTheme() {
    try {
      const t = localStorage.getItem(LS_THEME) || "chronicle";
      return THEME_IDS.has(t) ? t : "chronicle";
    } catch (_) {
      return "chronicle";
    }
  }

  function applyTheme(id) {
    const t = THEME_IDS.has(id) ? id : "chronicle";
    state.theme = t;
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(LS_THEME, t);
    } catch (_) {
      /* ignore */
    }
    // PWA 系统栏 / Home 指示条跟主题底色一致，避免底下一条纯黑
    try {
      const bg =
        getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() ||
        "#141810";
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.setAttribute("name", "theme-color");
        document.head.appendChild(meta);
      }
      meta.setAttribute("content", bg);
    } catch (_) {
      /* ignore */
    }
    const mermaidTheme =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--mermaid-theme")
        .trim() || "dark";
    if (window.mermaid) {
      try {
        window.mermaid.initialize({
          startOnLoad: false,
          theme: mermaidTheme,
          securityLevel: "loose",
          fontFamily: "Sora, sans-serif",
        });
      } catch (_) {
        /* ignore */
      }
    }
    try {
      document.documentElement.dispatchEvent(
        new CustomEvent("chiron:theme", { detail: { theme: t } }),
      );
    } catch (_) {
      /* ignore */
    }
  }

  function enterRixin(view) {
    state.rixinMode = true;
    state.rixinView = view === "manage" ? "manage" : "today";
    state.settingsMode = false;
    state.practiceMode = false;
    state.pickingDim = null;
    state.pickingGraphs = false;
    state.graphId = null;
    state.graphPath = [];
    state.unitId = null;
    state.unitDetail = null;
    state.q = "";
    revealMainAfterNav();
    let boot;
    if (state.rixinView === "manage") boot = rixinCtrl.enterManage();
    else if (view === "week") boot = rixinCtrl.enterWeek(); /* 深链兼容 */
    else boot = rixinCtrl.enterToday();
    Promise.resolve(boot).then(() => render()).catch((err) => {
      $("#main").innerHTML = `<div class="empty">日新加载失败：${esc(err.message || err)}</div>`;
    });
  }



  function enterSettings() {
    state.settingsMode = true;
    state.practiceMode = false;
    state.rixinMode = false;
    state.pickingDim = null;
    state.pickingGraphs = false;
    state.graphId = null;
    state.graphPath = [];
    state.unitId = null;
    state.unitDetail = null;
    state.q = "";
    revealMainAfterNav();
    render();
  }

  function exitSettings() {
    state.settingsMode = false;
    render();
  }

  let quizCtrl = null;
  let mindmapCtl = null;
  let searchTimer = null;

  function destroyMindmap() {
    if (mindmapCtl) {
      try {
        mindmapCtl.destroy();
      } catch (_) {
        /* ignore */
      }
      mindmapCtl = null;
    }
  }

  function setGraphViewMode(mode) {
    const next = mode === "tree" ? "tree" : "mindmap";
    if (state.graphViewMode === next) return;
    state.graphViewMode = next;
    try {
      localStorage.setItem(LS_GRAPH_VIEW, next);
    } catch (_) {
      /* ignore */
    }
    destroyMindmap();
    render();
  }

  const $ = (sel) => document.querySelector(sel);

  function api(path) {
    return fetch(state.base + path, { headers: { Accept: "application/json" } }).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
  }

  function activeFilterCount() {
    return DIMS.filter((d) => state.filters[d.id]).length;
  }

  function filteredUnits() {
    let list = state.units.slice();
    if (!state.practiceMode) {
      list = list.filter((u) => !((u.facets || {}).kinds || []).includes("interview"));
    }
    for (const d of DIMS) {
      const v = state.filters[d.id];
      if (!v) continue;
      list = list.filter((u) => ((u.facets || {})[d.id] || []).includes(v));
    }
    const q = state.q.trim().toLowerCase();
    if (q) {
      list = list.filter((u) => {
        const facets = u.facets || {};
        const hay = [
          u.title,
          u.id,
          ...(facets.projects || []),
          ...(facets.stacks || []),
          ...(facets.topics || []),
          ...(facets.kinds || []),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      });
    }
    return list;
  }

  function categoryCards(dim) {
    const map = state.byFacet[dim] || {};
    const tax = state.taxonomy[dim] || {};
    const keys = new Set([...Object.keys(map), ...Object.keys(tax)]);
    return [...keys]
      .map((value) => {
        const meta = tax[value] || {};
        const ids = map[value] || [];
        const count = ids.filter((id) => {
          const u = state.units.find((x) => x.id === id);
          return u && !((u.facets || {}).kinds || []).includes("interview");
        }).length;
        const graphId = ((state.graphs || {}).facet_bindings || {})[dim]?.[value] || null;
        const inTax = Boolean(meta.title);
        return {
          value,
          count,
          title: meta.title || value,
          blurb: meta.blurb || (graphId ? "进入知识图谱" : `与「${value}」相关的知识点集合。`),
          graphId,
          inTax,
        };
      })
      .filter((c) => {
        // 主题维：只展示受控词表，或有图谱绑定；隐藏一次性碎标签
        if (dim === "topics") {
          if (c.graphId) return true;
          if (c.inTax) return c.count > 0 || c.value === "glean";
          return false;
        }
        return c.count > 0 || c.graphId || c.inTax;
      })
      .sort((a, b) => {
        if (a.graphId && !b.graphId) return -1;
        if (!a.graphId && b.graphId) return 1;
        return (b.count || 0) - (a.count || 0) || String(a.title).localeCompare(String(b.title), "zh");
      });
  }

  function graphCatalogCards() {
    const graphs = (state.graphs && state.graphs.graphs) || {};
    return Object.values(graphs)
      .map((g) => ({
        id: g.id,
        title: g.title || g.id,
        blurb: g.blurb || "知识图谱",
        nodeCount: Object.keys(g.nodes || {}).length,
      }))
      .sort((a, b) => String(a.title).localeCompare(String(b.title), "zh"));
  }

  function otherFiltersHint(exceptDim) {
    const bits = DIMS.filter((d) => d.id !== exceptDim && state.filters[d.id]).map(
      (d) => `${d.label}·${state.filters[d.id]}`
    );
    if (!bits.length) return "选择一张分类卡；之后可再点其他维度叠加";
    return `将与已选「${bits.join("，")}」取交集`;
  }

  function isTableSep(line) {
    return /^\s*\|?[\s\-:|]+\|?\s*$/.test(line) && /---/.test(line);
  }

  function splitTableRow(line) {
    let s = line.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map((c) => c.trim());
  }

  function mdToHtml(md) {
    const lines = (md || "").split("\n");
    const out = [];
    let inCode = false;
    let listType = null; // "ul" | "ol"
    let inBq = false;
    let i = 0;

    const closeList = () => {
      if (listType) {
        out.push(listType === "ol" ? "</ol>" : "</ul>");
        listType = null;
      }
    };
    const closeBq = () => {
      if (inBq) {
        out.push("</blockquote>");
        inBq = false;
      }
    };
    const openList = (type) => {
      if (listType === type) return;
      closeList();
      out.push(type === "ol" ? "<ol>" : "<ul>");
      listType = type;
    };

    while (i < lines.length) {
      const line = lines[i];
      if (line.startsWith("```")) {
        closeList();
        closeBq();
        if (inCode) {
          if (inCode === "mermaid") out.push("</div>");
          else out.push("</code></pre>");
          inCode = false;
        } else {
            const rawLang = line.slice(3).trim().toLowerCase();
          if (rawLang === "mermaid") {
            out.push('<div class="mermaid">');
            inCode = "mermaid";
          } else {
            const aliases = {
              objc: "objectivec",
              "objective-c": "objectivec",
              swift: "swift",
              ts: "typescript",
              js: "javascript",
              sh: "bash",
              shell: "bash",
              yml: "yaml",
              text: "plaintext",
              txt: "plaintext",
            };
            const lang = aliases[rawLang] || rawLang;
            const cls = lang
              ? ` class="language-${esc(lang)}" data-language="${esc(lang)}"`
              : "";
            out.push(`<pre class="md-code"${lang ? ` data-language="${esc(lang)}"` : ""}><code${cls}>`);
            inCode = lang || "code";
          }
        }
        i += 1;
        continue;
      }
      if (inCode) {
        if (inCode === "mermaid") out.push(line + "\n");
        else out.push(esc(line) + "\n");
        i += 1;
        continue;
      }

      // GFM table
      if (
        line.trim().startsWith("|") &&
        i + 1 < lines.length &&
        isTableSep(lines[i + 1])
      ) {
        closeList();
        closeBq();
        const header = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|") && !isTableSep(lines[i])) {
          rows.push(splitTableRow(lines[i]));
          i += 1;
        }
        out.push('<table class="md-table"><thead><tr>');
        header.forEach((c) => out.push(`<th>${inline(c)}</th>`));
        out.push("</tr></thead><tbody>");
        rows.forEach((row) => {
          out.push("<tr>");
          header.forEach((_, idx) => out.push(`<td>${inline(row[idx] || "")}</td>`));
          out.push("</tr>");
        });
        out.push("</tbody></table>");
        continue;
      }

      const hm = /^(#{1,6})\s+(.*)$/.exec(line);
      if (hm) {
        closeList();
        closeBq();
        const lv = hm[1].length;
        out.push(`<h${lv}>${inline(hm[2])}</h${lv}>`);
        i += 1;
        continue;
      }

      if (/^>\s?/.test(line)) {
        closeList();
        if (!inBq) {
          out.push("<blockquote>");
          inBq = true;
        }
        const body = line.replace(/^>\s?/, "");
        out.push(body.trim() ? `<p>${inline(body)}</p>` : "");
        i += 1;
        continue;
      }
      if (inBq) closeBq();

      const ol = /^(\d+)\.\s+(.*)$/.exec(line);
      if (ol) {
        openList("ol");
        out.push(`<li>${inline(ol[2])}</li>`);
        i += 1;
        continue;
      }

      if (/^[-*]\s+/.test(line)) {
        openList("ul");
        out.push(`<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`);
        i += 1;
        continue;
      }

      if (/^---+\s*$/.test(line)) {
        closeList();
        out.push("<hr/>");
        i += 1;
        continue;
      }

      if (!line.trim()) {
        closeList();
        i += 1;
        continue;
      }
      closeList();
      // images ![alt](url)
      const imgOnly = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/.exec(line.trim());
      if (imgOnly) {
        out.push(
          `<p class="md-img"><img src="${esc(imgOnly[2])}" alt="${esc(imgOnly[1])}" loading="lazy"/></p>`
        );
        i += 1;
        continue;
      }
      out.push(`<p>${inline(line)}</p>`);
      i += 1;
    }
    if (inCode) {
      if (inCode === "mermaid") out.push("</div>");
      else out.push("</code></pre>");
    }
    closeList();
    closeBq();
    // Parts already include their own newlines (esp. code fences). Do NOT join with "\n"
    // or every code line becomes double-spaced in <pre>.
    return out.join("");
  }

  const _scriptLoads = {};
  function loadScriptOnce(relPath) {
    const src = `${state.base || ""}${relPath}`;
    if (_scriptLoads[src]) return _scriptLoads[src];
    _scriptLoads[src] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`load failed: ${relPath}`));
      document.head.appendChild(s);
    });
    return _scriptLoads[src];
  }
  async function ensureHljs() {
    if (window.hljs || typeof hljs !== "undefined") return;
    await loadScriptOnce("/static/vendor/highlight-bundle.min.js");
  }
  async function ensureMermaid() {
    if (window.mermaid) return;
    await loadScriptOnce("/static/vendor/mermaid.min.js");
    try {
      const mermaidTheme =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--mermaid-theme")
          .trim() || "dark";
      window.mermaid.initialize({
        startOnLoad: false,
        theme: mermaidTheme,
        securityLevel: "loose",
        fontFamily: "Sora, sans-serif",
      });
    } catch (_) {
      /* ignore */
    }
  }

  function applyHighlight(el) {
    const hl = window.hljs || (typeof hljs !== "undefined" ? hljs : null);
    if (!hl) return;
    el.querySelectorAll("pre code").forEach((block) => {
      try {
        block.removeAttribute("data-highlighted");
        const lang =
          block.getAttribute("data-language") ||
          [...block.classList]
            .find((c) => c.startsWith("language-"))
            ?.replace(/^language-/, "") ||
          "";
        if (lang && typeof hl.getLanguage === "function" && hl.getLanguage(lang)) {
          const result = hl.highlight(block.textContent, {
            language: lang,
            ignoreIllegals: true,
          });
          block.innerHTML = result.value;
          block.classList.add("hljs");
          if (!block.classList.contains(`language-${lang}`)) {
            block.classList.add(`language-${lang}`);
          }
          block.dataset.highlighted = "yes";
        } else {
          hl.highlightElement(block);
        }
      } catch (_) {
        try {
          hl.highlightElement(block);
        } catch (__) {
          /* ignore */
        }
      }
    });
  }

  function applyMermaid(el) {
    const mermaidApi = window.mermaid;
    if (!mermaidApi) return;
    const nodes = [...el.querySelectorAll(".mermaid")].filter(
      (n) => !n.getAttribute("data-processed") && !(n.querySelector && n.querySelector("svg"))
    );
    if (!nodes.length) return;
    nodes.forEach((n) => {
      n.style.whiteSpace = "pre-wrap";
    });
    try {
      if (typeof mermaidApi.run === "function") {
        Promise.resolve(mermaidApi.run({ nodes })).catch(() => {
          /* ignore */
        });
      }
    } catch (_) {
      /* ignore */
    }
  }

  function enhanceRenderedMarkdown(root) {
    const el = root || document;
    const needHl = !!el.querySelector("pre code");
    const needMm = !!el.querySelector(".mermaid");
    if (!needHl && !needMm) return;
    const tasks = [];
    if (needHl) tasks.push(ensureHljs());
    if (needMm) tasks.push(ensureMermaid());
    Promise.all(tasks)
      .then(() => {
        if (needHl) applyHighlight(el);
        if (needMm) applyMermaid(el);
      })
      .catch(() => {
        /* 库加载失败时仍显示纯文本 */
      });
  }

  function stripLeadingTitleH1(md, title) {
    let text = (md || "").trim();
    const t = (title || "").trim();
    if (!t) return text;
    const escTitle = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`^#\\s+${escTitle}\\s*\\n+`, "i"), "");
    return text;
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function inline(s) {
    let t = esc(s);
    const slots = [];
    const park = (html) => {
      const i = slots.length;
      slots.push(html);
      return `\uE000${i}\uE001`;
    };
    // park images & links first so later _italic_ cannot corrupt attributes like chr_kb_…
    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, url) => {
      return park(`<img src="${url}" alt="${alt}" loading="lazy" class="md-inline-img"/>`);
    });
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label, url) => {
      if (/^unit:/i.test(url)) {
        const id = url.slice(5);
        return park(
          `<a href="#u=${encodeURIComponent(id)}" class="kb-md-link" data-unit="${esc(id)}">${label}</a>`
        );
      }
      if (/^graph:/i.test(url)) {
        const nid = url.slice(6);
        return park(
          `<a href="#gnode=${encodeURIComponent(nid)}" class="kb-md-link" data-gnode="${esc(nid)}">${label}</a>`
        );
      }
      const safe = /^(https?:|mailto:|\/|#)/i.test(url) ? url : "#";
      const blank = /^(https?:|mailto:)/i.test(safe)
        ? ` target="_blank" rel="noopener noreferrer"`
        : "";
      return park(`<a href="${safe}"${blank}>${label}</a>`);
    });
    t = t.replace(/`([^`]+)`/g, (_m, code) => park(`<code>${code}</code>`));
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");
    t = t.replace(/(?<!_)_([^_]+)_(?!_)/g, "<em>$1</em>");
    t = t.replace(/\uE000(\d+)\uE001/g, (_m, i) => slots[Number(i)] || "");
    return t;
  }

  function fmtTime(iso) {
    if (!iso) return "";
    return iso.slice(0, 16).replace("T", " ");
  }

  function setHash() {
    const p = new URLSearchParams();
    if (state.settingsMode) p.set("mode", "settings");
    else if (state.rixinMode) p.set("mode", state.rixinView === "manage" ? "rixin-manage" : "rixin");
    else if (state.practiceMode) p.set("mode", "practice");
    if (state.unitId) p.set("u", state.unitId);
    if (state.pickingDim) p.set("pick", state.pickingDim);
    if (state.graphId) {
      p.set("graph", state.graphId);
      if (state.graphPath.length) p.set("gpath", state.graphPath.join(","));
    }
    for (const d of DIMS) {
      if (state.filters[d.id]) p.set(d.id, state.filters[d.id]);
    }
    if (state.q) p.set("q", state.q);
    const qs = p.toString();
    history.replaceState(null, "", qs ? `#${qs}` : location.pathname + location.search);
  }

  function readHash() {
    const raw = location.hash.replace(/^#/, "");
    if (!raw) return;
    const p = new URLSearchParams(raw);
    state.unitId = p.get("u");
    state.pickingDim = p.get("pick");
    state.q = p.get("q") || "";
    state.settingsMode = p.get("mode") === "settings";
    // 旧 mode=learn / learn-review → 日新（方案 C）
    let _mode = p.get("mode");
    if (!_mode && location.pathname.endsWith("/today")) _mode = "rixin";
    if (_mode === "learn" || _mode === "learn-review") _mode = "rixin";
    state.rixinMode = _mode === "rixin" || _mode === "rixin-week" || _mode === "rixin-manage";
    state.rixinView = _mode === "rixin-manage" ? "manage" : "today";
    /* rixin-week 深链：侧栏仍算今日，页内打开周历 */
    state._rixinOpenWeek = _mode === "rixin-week";
    state.practiceMode = p.get("mode") === "practice";
    state.graphId = p.get("graph");
    state.graphPath = (p.get("gpath") || "").split(",").filter(Boolean);
    for (const d of DIMS) state.filters[d.id] = p.get(d.id);
    if (!state.pickingDim && p.get("dim") && !p.get(p.get("dim"))) {
      state.pickingDim = p.get("dim");
    }
    if (p.get("cat") && p.get("dim") && !state.filters[p.get("dim")]) {
      state.filters[p.get("dim")] = p.get("cat");
    }
  }

  function applySidebarClass() {
    const shell = $("#shell");
    if (!shell) return;
    const mobile = isMobileShell();
    shell.classList.toggle("touch-ui", mobile);
    shell.classList.toggle("collapsed", state.sidebarCollapsed);
    // 触控壳不把「展开」写进 LS，避免下次进页又卡死在开着的抽屉
    if (!mobile) {
      localStorage.setItem(LS_KEY, state.sidebarCollapsed ? "1" : "0");
    } else if (state.sidebarCollapsed) {
      localStorage.setItem(LS_KEY, "1");
    }
    const collapseBtn = $("#btn-collapse");
    if (collapseBtn) {
      collapseBtn.setAttribute("aria-expanded", state.sidebarCollapsed ? "false" : "true");
      collapseBtn.title = state.sidebarCollapsed ? "展开侧栏" : "收起侧栏";
    }
    const backdrop = $("#backdrop");
    if (backdrop) {
      const show = mobile && !state.sidebarCollapsed;
      backdrop.classList.toggle("is-open", show);
      backdrop.hidden = !show;
      backdrop.setAttribute("aria-hidden", show ? "false" : "true");
    }
  }

  function setSidebarCollapsed(v) {
    state.sidebarCollapsed = !!v;
    applySidebarClass();
  }

  function goHome() {
    state.pickingDim = null;
    state.pickingGraphs = false;
    state.unitId = null;
    state.unitDetail = null;
    state.practiceMode = false;
    state.settingsMode = false;

    state.rixinMode = false;

    state.graphId = null;
    state.graphPath = [];
    state.graphExpanded = {};
    state.graphCollapsed = {};
    for (const d of DIMS) state.filters[d.id] = null;
    state.q = "";
    render();
  }

  function clearUnit() {
    state.unitId = null;
    state.unitDetail = null;
    render();
  }

  function enterPractice() {
    state.settingsMode = false;

    state.rixinMode = false;

    state.practiceMode = true;
    state.pickingDim = null;
    state.graphId = null;
    state.graphPath = [];
    state.graphExpanded = {};
    state.graphCollapsed = {};
    state.unitId = null;
    state.unitDetail = null;
    for (const d of DIMS) state.filters[d.id] = null;
    state.q = "";
    revealMainAfterNav();
    render();
    if (quizCtrl) quizCtrl.openFirstUnanswered(null);
  }

  function exitPractice() {
    state.practiceMode = false;
    state.unitId = null;
    state.unitDetail = null;
    render();
  }

  /** 点维度：进入该维度的分类挑选（不清除其他已选筛选） */
  function selectDim(dim) {
    state.settingsMode = false;

    state.rixinMode = false;

    state.unitId = null;
    state.unitDetail = null;
    state.pickingGraphs = false;
    // 再次点击正在挑选的同一维度 → 取消挑选
    if (state.pickingDim === dim) {
      state.pickingDim = null;
      render();
      return;
    }
    state.pickingDim = dim;
    // 换维度选分类时暂离图谱主区（hash 仍可保留 graph，取消挑选可回到树）
    revealMainAfterNav();
    render();
  }

  function currentGraph() {
    if (!state.graphId || !state.graphs) return null;
    return (state.graphs.graphs || {})[state.graphId] || null;
  }

  function graphNode(id) {
    const g = currentGraph();
    if (!g) return null;
    return (g.nodes || {})[id] || null;
  }

  function enterGraph(graphId, facetDim, facetValue) {
    const g = (state.graphs.graphs || {})[graphId];
    if (!g) return false;
    state.settingsMode = false;

    state.rixinMode = false;

    state.practiceMode = false;
    state.graphId = graphId;
    state.graphPath = g.root_id ? [g.root_id] : [];
    state.graphExpanded = {};
    state.graphCollapsed = {};
    state.pickingDim = null;
    state.pickingGraphs = false;
    state.unitId = null;
    state.unitDetail = null;
    if (facetDim && facetValue) state.filters[facetDim] = facetValue;
    revealMainAfterNav();
    render();
    return true;
  }

  function exitGraph() {
    state.graphId = null;
    state.graphPath = [];
    state.graphExpanded = {};
    state.graphCollapsed = {};
    render();
  }

  function graphGoBack() {
    if (state.unitId) {
      goBack();
      return;
    }
    if (state.graphPath.length > 1) {
      state.graphPath = state.graphPath.slice(0, -1);
      state.unitId = null;
      state.unitDetail = null;
      render();
      return;
    }
    if (state.navStack.length) {
      goBack();
      return;
    }
    // leave graph → back to dimension category pick for stacks if filter set
    const dim = "stacks";
    state.graphId = null;
    state.graphPath = [];
    state.graphExpanded = {};
    state.graphCollapsed = {};
    state.unitId = null;
    state.unitDetail = null;
    if (state.filters[dim]) {
      state.pickingDim = dim;
      state.filters[dim] = null;
    }
    render();
  }

  function backToGraph() {
    if (!state.graphId) {
      clearUnit();
      return;
    }
    state.unitId = null;
    state.unitDetail = null;
    state.pickingDim = null;
    render();
  }

  function captureOrigin() {
    return {
      rixinMode: state.rixinMode,
      rixinView: state.rixinView,
      graphId: state.graphId,
      graphPath: (state.graphPath || []).slice(),
      graphExpanded: { ...(state.graphExpanded || {}) },
      graphCollapsed: { ...(state.graphCollapsed || {}) },
      practiceMode: state.practiceMode,
      unitId: state.unitId,
      pickingDim: state.pickingDim,
      pickingGraphs: state.pickingGraphs,
      q: state.q,
      filters: { ...state.filters },
    };
  }

  function pushOrigin() {
    /* 练习里换题不记栈，上一题/下一题自己管 */
    if (state.practiceMode && state.unitId) return;
    const origin = captureOrigin();
    const top = state.navStack[state.navStack.length - 1];
    if (
      top &&
      top.unitId === origin.unitId &&
      top.rixinMode === origin.rixinMode &&
      top.graphId === origin.graphId &&
      top.practiceMode === origin.practiceMode &&
      top.q === origin.q &&
      (top.graphPath || []).join(",") === (origin.graphPath || []).join(",")
    ) {
      return;
    }
    state.navStack.push(origin);
    if (state.navStack.length > 40) state.navStack.shift();
  }

  function backTargetLabel() {
    const origin = state.navStack[state.navStack.length - 1];
    if (!origin) {
      if (state.unitId && state.graphId) return "← 返回图谱";
      return "";
    }
    if (origin.unitId) return "← 返回上一篇";
    if (origin.rixinMode) return "← 返回日新";
    if (origin.graphId) return "← 返回图谱";
    if (origin.q) return "← 返回搜索";
    if (origin.practiceMode) return "← 返回练习";
    return "← 返回";
  }

  function backButtonHtml(id) {
    if (!state.unitId) return "";
    const label = backTargetLabel();
    if (!label) return "";
    return `<button type="button" class="nav-back" id="${id}" data-nav="back">${label}</button>`;
  }

  function crumbBackPrefix() {
    const btn = backButtonHtml("nav-back-crumb");
    return btn ? `${btn}<span class="sep">/</span>` : "";
  }

  function goBack() {
    const origin = state.navStack.pop();
    if (!origin) {
      if (state.graphId) backToGraph();
      else clearUnit();
      return;
    }
    state.rixinMode = !!origin.rixinMode;
    state.rixinView = origin.rixinView || "today";
    state.settingsMode = false;
    state.graphId = origin.graphId;
    state.graphPath = origin.graphPath || [];
    state.graphExpanded = origin.graphExpanded || {};
    state.graphCollapsed = origin.graphCollapsed || {};
    state.practiceMode = !!origin.practiceMode;
    state.pickingDim = origin.pickingDim;
    state.pickingGraphs = !!origin.pickingGraphs;
    state.q = origin.q || "";
    if (origin.filters) state.filters = origin.filters;
    if (origin.unitId) {
      openUnit(origin.unitId, { push: false });
      return;
    }
    state.unitId = null;
    state.unitDetail = null;
    render();
  }

  function isGraphNodeExpanded(nid, pathSet, focusId) {
    if ((state.graphCollapsed || {})[nid]) return false;
    if (pathSet.has(nid) || nid === focusId) return true;
    return !!(state.graphExpanded || {})[nid];
  }

  function toggleGraphExpand(nodeId) {
    const g = currentGraph();
    const focusId = state.graphPath[state.graphPath.length - 1] || (g && g.root_id);
    const pathSet = new Set(state.graphPath);
    const open = isGraphNodeExpanded(nodeId, pathSet, focusId);
    state.graphExpanded = { ...(state.graphExpanded || {}) };
    state.graphCollapsed = { ...(state.graphCollapsed || {}) };
    if (open) {
      state.graphCollapsed[nodeId] = true;
      delete state.graphExpanded[nodeId];
    } else {
      delete state.graphCollapsed[nodeId];
      if (!pathSet.has(nodeId) && nodeId !== focusId) state.graphExpanded[nodeId] = true;
    }
    render();
  }

  function graphPathToNode(nodeId) {
    const g = currentGraph();
    if (!g || !nodeId) return null;
    const parentOf = {};
    for (const [id, n] of Object.entries(g.nodes || {})) {
      for (const c of n.children || []) parentOf[c] = id;
    }
    const chain = [];
    let cur = nodeId;
    const seen = new Set();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      chain.unshift(cur);
      cur = parentOf[cur];
    }
    if (g.root_id && chain[0] !== g.root_id && (g.nodes || {})[g.root_id]) {
      if (!chain.includes(g.root_id)) chain.unshift(g.root_id);
    }
    return chain;
  }

  function focusGraphNode(nodeId) {
    const chain = graphPathToNode(nodeId);
    if (!chain) return;
    state.graphPath = chain;
    if (state.graphCollapsed && state.graphCollapsed[nodeId]) {
      state.graphCollapsed = { ...state.graphCollapsed };
      delete state.graphCollapsed[nodeId];
    }
    state.unitId = null;
    state.unitDetail = null;
    render();
  }

  /** Mindmap click: update path/crumb without remount (keeps pan/zoom). */
  function softFocusGraphNode(nodeId) {
    const chain = graphPathToNode(nodeId);
    if (!chain) return;
    state.graphPath = chain;
    if (state.graphCollapsed && state.graphCollapsed[nodeId]) {
      state.graphCollapsed = { ...state.graphCollapsed };
      delete state.graphCollapsed[nodeId];
    }
    state.unitId = null;
    state.unitDetail = null;
    renderCrumb();
    if (mindmapCtl) mindmapCtl.setFocus(nodeId);
  }

  function openGraphNode(nodeId) {
    const n = graphNode(nodeId);
    if (!n) return;
    const hasChildren = (n.children || []).length > 0;
    if (hasChildren) {
      state.graphPath = [...state.graphPath, nodeId];
      state.unitId = null;
      state.unitDetail = null;
      render();
      return;
    }
    const mounts = n.mounts || [];
    const canonical = mounts.find((m) => m.role === "canonical") || mounts[0];
    if (canonical && canonical.unit_id) {
      openUnit(canonical.unit_id);
      return;
    }
    // empty leaf: stay, show placeholder panel via re-render with selected leaf
    state.graphPath = [...state.graphPath, nodeId];
    render();
  }

  function pickCategory(dim, value) {
    const graphId = ((state.graphs || {}).facet_bindings || {})[dim]?.[value];
    if (graphId && enterGraph(graphId, dim, value)) return;
    state.filters[dim] = value;
    state.pickingDim = null;
    state.graphId = null;
    state.graphPath = [];
    state.unitId = null;
    state.unitDetail = null;
    render();
  }

  function clearFilter(dim) {
    state.filters[dim] = null;
    if (state.pickingDim === dim) state.pickingDim = null;
    if (dim === "stacks") {
      state.graphId = null;
      state.graphPath = [];
    }
    state.unitId = null;
    state.unitDetail = null;
    render();
  }

  function isInterviewUnit(d) {
    const kinds = (d.facets || {}).kinds || [];
    if (kinds.includes("interview")) return true;
    if (d.quiz === true || d.quiz === "true") return true;
    return false;
  }

  function catalogIsInterview(id) {
    const u = state.units.find((x) => x.id === id);
    if (!u) return false;
    return ((u.facets || {}).kinds || []).includes("interview");
  }

  function openPracticeUnit(id) {
    if (!(state.practiceMode && state.unitId === id)) pushOrigin();
    state.practiceMode = true;
    state.pickingDim = null;
    for (const d of DIMS) state.filters[d.id] = null;
    state.q = "";
    revealMainAfterNav();
    openUnit(id, { push: false });
  }

  function openUnit(id, opts) {
    if (!id) return;
    const push = !opts || opts.push !== false;
    state.settingsMode = false;

    // 浏览态点到面试题 → 进入练习答题卡，不嵌在知识卡里。
    // 必须在清掉日新模式之前记栈，否则返回时不知道是从复习页进来的。
    if (!state.practiceMode && catalogIsInterview(id)) {
      openPracticeUnit(id);
      return;
    }
    if (push && state.unitId !== id) pushOrigin();
    state.rixinMode = false;

    const prev = state.unitDetail;
    const targetIsInterview = catalogIsInterview(id);
    // 练习态点分册/知识卡：退出 practice-on，否则 softSwap 只换 #main，
    // 侧栏仍是答题壳，且 practice-on #main overflow:hidden 易看起来「没反应」。
    if (state.practiceMode && !targetIsInterview) {
      state.practiceMode = false;
    }
    // softSwap 仅面试题 ↔ 面试题（切题不拆卡）；目标非面试一律走全量 render
    const softSwap =
      state.practiceMode &&
      targetIsInterview &&
      prev &&
      !prev.error &&
      isInterviewUnit(prev) &&
      !!document.querySelector("#main .detail-wrap.quiz-mode");

    state.unitId = id;
    state.pickingDim = null;
    state.unitLoading = true;

    if (softSwap) {
      const card = document.querySelector("#main .detail-wrap.quiz-mode");
      if (card) card.classList.add("is-loading");
      renderCrumb();
      if (quizCtrl) quizCtrl.renderList();
      setHash();
    } else {
      state.unitDetail = null;
      render();
    }

    const reqId = id;
    api(`/api/unit/${encodeURIComponent(id)}`)
      .then((data) => {
        if (state.unitId !== reqId) return;
        state.unitDetail = data;
        state.unitLoading = false;
        if (softSwap && state.practiceMode) {
          renderCrumb();
          renderMain();
          if (quizCtrl) quizCtrl.renderList();
          setHash();
        } else {
          render();
        }
      })
      .catch(() => {
        if (state.unitId !== reqId) return;
        state.unitDetail = { error: true };
        state.unitLoading = false;
        render();
      });
  }

  function mode() {
    if (state.settingsMode) return "settings";
    if (state.rixinMode) return state.rixinView === "manage" ? "rixin-manage" : "rixin";
    if (state.unitId) return "detail";
    // 选维度分类优先于图谱，否则点侧栏会卡在 graph 页
    if (state.pickingGraphs) return "graph-catalog";
    if (state.pickingDim) return "categories";
    if (state.graphId) return "graph";
    // 关键字 → 统一检索（unit / 节点 / 图谱）；仅 facet 筛选仍走 units
    if (state.q.trim()) return "search";
    if (activeFilterCount() >= 1) return "units";
    return "home";
  }

  function renderSettings() {
    const cards = THEMES.map(
      (t) => `<button type="button" class="theme-card${
        state.theme === t.id ? " on" : ""
      }" data-theme-id="${esc(t.id)}" aria-pressed="${
        state.theme === t.id ? "true" : "false"
      }"><strong>${esc(t.label)}</strong><span>${esc(t.blurb)}</span></button>`,
    ).join("");
    return `<div class="settings-page">
      <header>
        <h2>设置</h2>
        <p>主题保存在本机浏览器，换设备需重选。</p>
      </header>
      <section class="settings-box">
        <h3>外观</h3>
        <div class="theme-grid" role="listbox" aria-label="主题">${cards}</div>
        <p class="hint">当前：${esc(
          (THEMES.find((t) => t.id === state.theme) || THEMES[0]).label,
        )}</p>
      </section>
    </div>`;
  }

  function scheduleUnifiedSearch() {
    const q = state.q.trim();
    if (searchTimer) clearTimeout(searchTimer);
    if (!q) {
      state.searchResult = null;
      state.searchLoading = false;
      return;
    }
    state.searchLoading = true;
    searchTimer = setTimeout(async () => {
      const req = q;
      try {
        const data = await api(
          `/api/search?q=${encodeURIComponent(req)}&limit=30`,
        );
        if (state.q.trim() !== req) return;
        state.searchResult = data;
        state.searchLoading = false;
        if (mode() === "search") renderMain();
      } catch (_) {
        if (state.q.trim() !== req) return;
        state.searchResult = {
          q: req,
          total: 0,
          groups: { unit: [], node: [], graph: [] },
          error: true,
        };
        state.searchLoading = false;
        if (mode() === "search") renderMain();
      }
    }, 220);
  }

  function openSearchHit(hit) {
    if (!hit || !hit.type) return;
    state.q = state.q; // keep query in box
    if (hit.type === "unit") {
      openUnit(hit.id);
      return;
    }
    if (hit.type === "graph") {
      enterGraph(hit.id);
      return;
    }
    if (hit.type === "node" && hit.graph_id) {
      const g = (state.graphs.graphs || {})[hit.graph_id];
      if (!g) return;
      state.graphId = hit.graph_id;
      state.graphPath = g.root_id ? [g.root_id] : [];
      state.graphExpanded = {};
      state.graphCollapsed = {};
      state.pickingDim = null;
      state.pickingGraphs = false;
      state.unitId = null;
      state.unitDetail = null;
      focusGraphNode(hit.id);
    }
  }

  function renderDimNav() {
    const el = $("#dim-nav");
    // 选主题/项目等维度时，即使 hash 仍带 graph=…，也不应让「知识图谱」保持高亮
    const graphActive =
      !state.rixinMode &&
      !state.settingsMode &&
      !state.practiceMode &&
      !state.pickingDim &&
      (state.pickingGraphs || state.graphId)
        ? "active"
        : "";
    const graphBtn = `<button type="button" class="dim-btn ${graphActive}" data-graphs="1">
        <strong>知识图谱</strong>
        <span>放射导图 · 可切树状</span>
      </button>`;
    el.innerHTML =
      graphBtn +
      DIMS.map((d) => {
        const picked = state.filters[d.id];
        const active =
                    !state.rixinMode &&
          !state.settingsMode &&
          !state.practiceMode &&
          state.pickingDim === d.id
            ? "active"
            : picked
              ? "has-filter"
              : "";
        const sub = picked ? `已选 ${picked}` : d.hint;
        return `<button type="button" class="dim-btn ${active}" data-dim="${d.id}">
        <strong>${esc(d.label)}</strong>
        <span>${esc(sub)}</span>
      </button>`;
      }).join("");
    el.querySelectorAll("[data-graphs]").forEach((btn) => {
      btn.addEventListener("click", () => {
        // 回到图谱目录：清掉正在浏览的单图，避免仍停在 graph 树
        // 须退出设置/学习/练习，否则 mode() 仍优先 settings 导致「没反应」
        state.settingsMode = false;

    state.rixinMode = false;

        state.practiceMode = false;
        state.pickingGraphs = true;
        state.pickingDim = null;
        state.graphId = null;
        state.graphPath = [];
        state.graphExpanded = {};
        state.graphCollapsed = {};
        state.unitId = null;
        state.unitDetail = null;
        revealMainAfterNav();
        render();
      });
    });
    el.querySelectorAll("[data-dim]").forEach((btn) => {
      btn.addEventListener("click", () => selectDim(btn.getAttribute("data-dim")));
    });
  }

  function renderFilters() {
    const el = $("#filters");
    const chips = [];
    for (const d of DIMS) {
      const v = state.filters[d.id];
      if (!v) continue;
      chips.push(
        `<span class="chip">${esc(d.label)} · ${esc(v)} <button type="button" data-clear="${d.id}" aria-label="移除">×</button></span>`
      );
    }
    if (!chips.length) {
      el.innerHTML = `<span class="muted">点左侧维度，在主区选分类</span>`;
      return;
    }
    el.innerHTML = chips.join("") + `<button type="button" class="clear" id="clear-all">清除全部</button>`;
    el.querySelectorAll("[data-clear]").forEach((b) => {
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        clearFilter(b.getAttribute("data-clear"));
      });
    });
    const ca = $("#clear-all");
    if (ca) ca.addEventListener("click", goHome);
  }

  function renderCrumb() {
    const el = $("#crumb");
    if (state.settingsMode) {
      el.innerHTML = `<button type="button" data-nav="home">编年</button><span class="sep">/</span><span>设置</span>`;
      el.querySelectorAll("[data-nav]").forEach((b) => {
        b.addEventListener("click", () => {
          if (b.getAttribute("data-nav") === "home") goHome();
        });
      });
      return;
    }
    if (state.rixinMode) {
      el.innerHTML = `<button type="button" data-nav="home">编年</button><span class="sep">/</span><span>日新 · ${
        state.rixinView === "manage" ? "管理" : "今日"
      }</span>`;
      el.querySelectorAll("[data-nav]").forEach((b) => {
        b.addEventListener("click", () => {
          if (b.getAttribute("data-nav") === "home") goHome();
        });
      });
      return;
    }
    if (state.practiceMode) {
      el.innerHTML = `${crumbBackPrefix()}<button type="button" data-nav="home">编年</button><span class="sep">/</span><span>面试练习</span>${
        state.unitId ? `<span class="sep">/</span><span>答题</span>` : ""
      }`;
      el.querySelectorAll("[data-nav]").forEach((b) => {
        b.addEventListener("click", () => {
          const nav = b.getAttribute("data-nav");
          if (nav === "home") goHome();
          if (nav === "back") goBack();
        });
      });
      return;
    }
    const m = mode();
    const parts = [`<button type="button" data-nav="home">编年</button>`];
    if (m === "graph-catalog") {
      parts.push(`<span class="sep">/</span><span>知识图谱</span>`);
    } else if (m === "categories") {
      const dim = DIMS.find((d) => d.id === state.pickingDim);
      parts.push(`<span class="sep">/</span><span>选${esc(dim ? dim.label : "")}</span>`);
    } else if (m === "graph" || (m === "detail" && state.graphId)) {
      const g = currentGraph();
      parts.push(
        `<span class="sep">/</span><button type="button" data-nav="graph-root">${esc(
          (g && g.title) || state.graphId || "图谱"
        )}</button>`
      );
      const nodes = (g && g.nodes) || {};
      state.graphPath.forEach((nid, i) => {
        if (i === 0) return;
        const n = nodes[nid];
        const label = (n && n.title) || nid;
        if (i === state.graphPath.length - 1 && m === "graph") {
          parts.push(`<span class="sep">/</span><span>${esc(label)}</span>`);
        } else {
          parts.push(
            `<span class="sep">/</span><button type="button" data-nav="graph-idx" data-idx="${i}">${esc(
              label
            )}</button>`
          );
        }
      });
      if (m === "detail") {
        parts.push(
          `<span class="sep">/</span><button type="button" data-nav="back-graph">知识卡</button>`
        );
      }
    } else if (m === "units" || m === "detail") {
      const labels = DIMS.filter((d) => state.filters[d.id]).map((d) => `${d.label}:${state.filters[d.id]}`);
      if (labels.length) {
        parts.push(`<span class="sep">/</span><span>${esc(labels.join(" · "))}</span>`);
      } else if (state.q.trim()) {
        parts.push(`<span class="sep">/</span><span>搜索</span>`);
      }
      if (m === "detail") parts.push(`<span class="sep">/</span><span>详情</span>`);
    }
    el.innerHTML = crumbBackPrefix() + parts.join("");
    el.querySelectorAll("[data-nav]").forEach((b) => {
      b.addEventListener("click", () => {
        const nav = b.getAttribute("data-nav");
        if (nav === "home") goHome();
        if (nav === "back") goBack();
        if (nav === "graph-root") {
          const g = currentGraph();
          state.graphPath = g && g.root_id ? [g.root_id] : [];
          state.unitId = null;
          state.unitDetail = null;
          render();
        }
        if (nav === "graph-idx") {
          const idx = Number(b.getAttribute("data-idx"));
          state.graphPath = state.graphPath.slice(0, idx + 1);
          state.unitId = null;
          state.unitDetail = null;
          render();
        }
        if (nav === "back-graph") {
          const top = state.navStack[state.navStack.length - 1];
          if (top && !top.unitId && top.graphId === state.graphId) state.navStack.pop();
          backToGraph();
        }
      });
    });
  }

  function unitCardHtml(u) {
    const facets = u.facets || {};
    const tags = [];
    for (const d of DIMS) {
      for (const v of facets[d.id] || []) tags.push(`${d.label}:${v}`);
    }
    const isIv = (facets.kinds || []).includes("interview");
    const kicker = isIv ? "面试题 → 练习" : (facets.kinds || [])[0] || "unit";
    return `<button type="button" class="card ${isIv ? "card-interview" : ""}" data-unit="${esc(u.id)}">
      <div class="kicker">${esc(kicker)}</div>
      <h3>${esc(u.title || u.id)}</h3>
      <div class="meta">${esc(fmtTime(u.updated))} · rev ${esc(String(u.revision || 1))}</div>
      <div class="tags">${tags
        .slice(0, 6)
        .map((t) => `<span>${esc(t)}</span>`)
        .join("")}</div>
    </button>`;
  }

  function bindUnitCards(root) {
    root.querySelectorAll("[data-unit]").forEach((b) => {
      b.addEventListener("click", () => openUnit(b.getAttribute("data-unit")));
    });
  }

  function splitQuizBody(md) {
    const text = md || "";
    const ansIdx = text.search(/^##\s*参考答案\s*$/m);
    if (ansIdx < 0) return { visible: text, answer: "", hasAnswer: false };
    const before = text.slice(0, ansIdx).trim();
    const after = text.slice(ansIdx).replace(/^##\s*参考答案\s*\n?/, "");
    return { visible: before, answer: after.trim(), hasAnswer: true };
  }

  /** Strip leading H1 / duplicate 题面 that just repeats the title. */
  function quizVisibleHtml(title, visibleMd) {
    let md = (visibleMd || "").trim();
    const t = (title || "").trim();
    md = md.replace(/^#\s+.+\n+/, "");
    if (t) {
      const escTitle = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      md = md.replace(new RegExp(`^##\\s*题面\\s*\\n+${escTitle}\\s*\\n*`, "m"), "## 题面\n\n");
      md = md.replace(new RegExp(`^${escTitle}\\s*\\n+`), "");
    }
    // drop empty 题面 section header-only
    md = md.replace(/^##\s*题面\s*\n+(?=##\s)/m, "");
    return mdToHtml(md.trim());
  }

  function renderReviewHtml(review, meta) {
    if (!review) return "";
    const verdict =
      review.verdict === "pass" ? "通过" : review.verdict === "weak" ? "偏弱" : "未过";
    const list = (arr, empty) =>
      `<ul>${(arr && arr.length ? arr : [empty]).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const score = Number(review.score) || 0;
    return `<div class="review-score-row">
        <div class="review-score">${esc(String(score))}
          <span class="review-verdict verdict-${esc(review.verdict || "fail")}">${verdict}</span>
        </div>
        <div class="progress-track review-track" aria-hidden="true">
          <div class="progress-fill" style="width:${Math.max(0, Math.min(100, score))}%"></div>
        </div>
      </div>
      <p class="review-summary">${esc(review.summary || "")}</p>
      <h4>漏点</h4>${list(review.missing, "无明显漏点")}
      <h4>不严谨 / 错误</h4>${list(review.wrong, "未发现明显错误")}
      ${
        review.codeTips && review.codeTips.length
          ? `<h4>代码建议</h4>${list(review.codeTips, "")}`
          : ""
      }
      ${
        review.rewrite
          ? `<h4>优化稿</h4><div class="detail-body">${mdToHtml(
              review.rewrite.includes("```") ? review.rewrite : "```\n" + review.rewrite + "\n```"
            )}</div>`
          : ""
      }
      ${
        meta
          ? `<p class="muted review-meta">model=${esc(meta.model || "")}${
              meta.durationMs != null ? ` · ${esc(String(meta.durationMs))}ms` : ""
            }</p>`
          : ""
      }`;
  }

  /** Resolve related units from current graph (parent fascicle mounts). */
  function graphRelatedUnits(unitId) {
    const g = currentGraph();
    if (!g || !unitId) return [];
    const nodes = g.nodes || {};
    let nodeId = null;
    for (const [nid, n] of Object.entries(nodes)) {
      for (const m of n.mounts || []) {
        if (m.unit_id === unitId) {
          nodeId = nid;
          break;
        }
      }
      if (nodeId) break;
    }
    if (!nodeId) return [];
    const parentOf = {};
    for (const [id, n] of Object.entries(nodes)) {
      for (const c of n.children || []) parentOf[c] = id;
    }
    const out = [];
    const seen = new Set([unitId]);
    const pushMounts = (nid, roleHint) => {
      const n = nodes[nid];
      if (!n) return;
      for (const m of n.mounts || []) {
        const uid = m.unit_id;
        if (!uid || seen.has(uid)) continue;
        seen.add(uid);
        const u = state.units.find((x) => x.id === uid);
        out.push({
          id: uid,
          title: (u && u.title) || uid,
          hint: roleHint || n.title || "",
        });
      }
    };
    const parent = parentOf[nodeId];
    if (parent) pushMounts(parent, "父节点分册");
    // depends_on targets
    for (const dep of nodes[nodeId].depends_on || []) pushMounts(dep, "依赖节点");
    return out;
  }

  function renderKnowledgeDetail(d) {
    const tags = [];
    const facets = d.facets || {};
    for (const dim of DIMS) {
      for (const v of facets[dim.id] || []) tags.push(`<span>${esc(dim.label)}:${esc(v)}</span>`);
    }
    const hist = (d.history || [])
      .slice()
      .reverse()
      .map((h) => `<li>${esc(fmtTime(h.at))} · r${esc(String(h.rev))} · ${esc(h.summary || "")}</li>`)
      .join("");
    const relatedMap = new Map();
    for (const r of d.relatedUnits || []) relatedMap.set(r.id, r);
    for (const r of graphRelatedUnits(d.id)) {
      if (!relatedMap.has(r.id)) relatedMap.set(r.id, r);
    }
    const related = [...relatedMap.values()];
    const interviews = d.relatedInterviews || [];
    const relatedHtml = related.length
      ? `<ul class="kb-link-list">${related
          .map(
            (r) =>
              `<li><button type="button" class="kb-link" data-unit="${esc(r.id)}">${esc(
                r.title || r.id
              )}${r.hint ? ` <span class="muted">· ${esc(r.hint)}</span>` : ""}</button></li>`
          )
          .join("")}</ul>`
      : `<p class="muted">暂无关联知识点</p>`;
    const ivHtml = interviews.length
      ? `<ul class="kb-link-list interview-list">${interviews
          .map(
            (r) =>
              `<li><button type="button" class="kb-link interview" data-interview="${esc(r.id)}">${esc(
                r.title || r.id
              )} <span class="muted">→ 答题</span></button></li>`
          )
          .join("")}</ul>`
      : `<p class="muted">暂无关联面试题（可从本知识点的分册「面试项」导入）</p>`;

    // 返回只保留顶栏 crumb（crumbBackPrefix），避免与卡内「← 返回日新」重复

    return `<article class="detail-wrap knowledge-mode">
      <div class="kb-body">
        <div class="tags kb-tags">${tags.join("")}</div>
        <h1>${esc(d.title || d.id)}</h1>
        <div class="detail-body kb-content">${mdToHtml(stripLeadingTitleH1(d.body || "", d.title || ""))}</div>
        <section class="kb-section">
          <h2>关联 · 衍生</h2>
          <p class="kb-section-hint">含图谱父分册与 meta.links.related</p>
          ${relatedHtml}
        </section>
        <section class="kb-section kb-interviews">
          <h2>相关面试题</h2>
          <p class="kb-section-hint">点击进入面试练习答题卡</p>
          ${ivHtml}
        </section>
        <details class="kb-history">
          <summary>更新历史</summary>
          <ol>${hist || "<li>暂无记录</li>"}</ol>
        </details>
      </div>
    </article>`;
  }

  function openGraphNodeUnitOrFocus(nodeId) {
    const n = graphNode(nodeId);
    if (!n) return;
    focusGraphNode(nodeId);
    const mounts = n.mounts || [];
    const canonical = mounts.find((m) => m.role === "canonical") || mounts[0];
    if (canonical && canonical.unit_id) openUnit(canonical.unit_id);
  }

  /** 知识卡 / 答题卡正文里的 unit: · graph: 链接（mdToHtml 已写成 data-unit / data-gnode） */
  function bindInContentNavLinks() {
    document.querySelectorAll("#main [data-unit]").forEach((b) => {
      b.addEventListener("click", (e) => {
        e.preventDefault();
        const id = b.getAttribute("data-unit");
        if (id) openUnit(id);
      });
    });
    document.querySelectorAll("#main [data-gnode]").forEach((b) => {
      b.addEventListener("click", (e) => {
        e.preventDefault();
        openGraphNodeUnitOrFocus(b.getAttribute("data-gnode"));
      });
    });
    document.querySelectorAll("#main [data-interview]").forEach((b) => {
      b.addEventListener("click", () => openPracticeUnit(b.getAttribute("data-interview")));
    });
  }

  function bindKnowledgeDetail() {
    bindInContentNavLinks();
  }

  function renderQuizDetail(d) {
    const parts = splitQuizBody(d.body || "");
    const hist = (d.history || [])
      .slice()
      .reverse()
      .map((h) => `<li>${esc(fmtTime(h.at))} · r${esc(String(h.rev))} · ${esc(h.summary || "")}</li>`)
      .join("");
    const cat = quizCtrl ? quizCtrl.catLabel(d) : "";
    const starred = quizCtrl ? quizCtrl.isStarred(d.id) : false;
    const saved = quizCtrl ? quizCtrl.getSavedAnswer(d.id) : "";
    const nav = quizCtrl ? quizCtrl.navMeta() : { index: -1, total: 0, hasPrev: false, hasNext: false };
    const stored = quizCtrl ? quizCtrl.getStoredReview(d.id) : null;
    const pos =
      nav.index >= 0 ? `${nav.index + 1} / ${nav.total}` : nav.total ? `— / ${nav.total}` : "";
    return `<article class="detail-wrap quiz-mode">
      <div class="quiz-body">
      <header class="quiz-head">
        <div class="quiz-head-left">
          ${cat ? `<span class="quiz-chip">${esc(cat)}</span>` : ""}
          <span class="quiz-pos muted">${esc(pos)}</span>
        </div>
        <div class="quiz-nav">
          <button type="button" class="quiz-btn ghost" id="quiz-prev" ${nav.hasPrev ? "" : "disabled"}>上一题</button>
          <button type="button" class="quiz-btn ghost" id="quiz-next" ${nav.hasNext ? "" : "disabled"}>下一题</button>
          <button type="button" class="quiz-btn ghost" id="quiz-rand">随机</button>
          <button type="button" class="quiz-btn ghost" id="quiz-star">${starred ? "★ 重点" : "☆ 重点"}</button>
        </div>
      </header>
      <h1>${esc(d.title || d.id)}</h1>
      <div class="quiz-scroll">
        <div class="detail-body quiz-prompt">${quizVisibleHtml(d.title, parts.visible)}</div>
        <div class="quiz-panel">
          <label class="quiz-label" for="quiz-draft">你的口述 / 草稿</label>
          <textarea id="quiz-draft" class="quiz-draft" placeholder="先自答，再揭晓参考答案或交给 AI 分析…">${esc(saved)}</textarea>
          <div class="quiz-actions">
            <button type="button" class="quiz-btn" id="quiz-reveal">揭晓参考答案</button>
            <button type="button" class="quiz-btn ghost" id="quiz-hide" hidden>收起答案</button>
            <button type="button" class="quiz-btn" id="quiz-ai">AI 分析</button>
            <button type="button" class="quiz-btn ghost" id="quiz-save">保存作答</button>
          </div>
          <div class="quiz-answer hidden" id="quiz-answer">
            <h2>参考答案</h2>
            <div class="detail-body">${mdToHtml(parts.answer || "（暂无参考答案）")}</div>
          </div>
          <div class="quiz-review ${stored ? "" : "hidden"}" id="quiz-review">
            <div class="quiz-review-head">
              <h2>AI 分析</h2>
              <span class="muted" id="quiz-review-status">${
                stored ? "上次检测（已保存）" : ""
              }</span>
            </div>
            <div id="quiz-review-body">${stored ? renderReviewHtml(stored.review, stored.meta) : ""}</div>
          </div>
          <details class="quiz-history">
            <summary>更新历史</summary>
            <ol>${hist || "<li>暂无记录</li>"}</ol>
          </details>
        </div>
      </div>
      </div>
    </article>`;
  }

  function bindQuizDetail(d) {
    // 顶栏 crumb 已有返回；正文 unit: 链接必须在此绑定（此前漏绑 → 点分册无反应）
    bindInContentNavLinks();
    const reveal = $("#quiz-reveal");
    const hide = $("#quiz-hide");
    const ans = $("#quiz-answer");
    const draft = $("#quiz-draft");
    const save = $("#quiz-save");
    const star = $("#quiz-star");
    const prev = $("#quiz-prev");
    const next = $("#quiz-next");
    const rand = $("#quiz-rand");
    const ai = $("#quiz-ai");
    const reviewPanel = $("#quiz-review");
    const reviewBody = $("#quiz-review-body");
    const reviewStatus = $("#quiz-review-status");

    if (prev) prev.addEventListener("click", () => quizCtrl && quizCtrl.goRelative(-1));
    if (next) next.addEventListener("click", () => quizCtrl && quizCtrl.goRelative(1));
    if (rand) {
      rand.addEventListener("click", () => {
        const list = quizCtrl ? quizCtrl.getFiltered() : [];
        if (!list.length) return;
        const pick = list[Math.floor(Math.random() * list.length)];
        openUnit(pick.id);
      });
    }

    if (reveal && ans) {
      reveal.addEventListener("click", () => {
        ans.classList.remove("hidden");
        reveal.hidden = true;
        if (hide) hide.hidden = false;
      });
    }
    if (hide && ans && reveal) {
      hide.addEventListener("click", () => {
        ans.classList.add("hidden");
        hide.hidden = true;
        reveal.hidden = false;
      });
    }
    if (save && draft && quizCtrl) {
      save.addEventListener("click", () => {
        quizCtrl.rememberAnswer(d.id, draft.value);
        save.textContent = "已保存";
        setTimeout(() => {
          save.textContent = "保存作答";
        }, 1200);
      });
      draft.addEventListener("change", () => quizCtrl.rememberAnswer(d.id, draft.value));
    }
    if (star && quizCtrl) {
      star.addEventListener("click", () => {
        const on = quizCtrl.toggleStar(d.id);
        star.textContent = on ? "★ 重点" : "☆ 重点";
      });
    }

    if (ai && draft && quizCtrl) {
      ai.addEventListener("click", async () => {
        const userAnswer = draft.value || "";
        if (!userAnswer.trim()) {
          if (reviewStatus) reviewStatus.textContent = "请先填写作答";
          if (reviewPanel) reviewPanel.classList.remove("hidden");
          return;
        }
        quizCtrl.rememberAnswer(d.id, userAnswer);
        const parts = splitQuizBody(d.body || "");
        ai.disabled = true;
        if (reviewPanel) reviewPanel.classList.remove("hidden");
        if (reviewStatus) reviewStatus.textContent = "Cursor Agent 评审中…";
        if (reviewBody) {
          reviewBody.innerHTML = `<p class="muted">正在调用评审，通常需要十几秒到一分钟。</p>`;
        }
        try {
          const res = await fetch(state.base + "/api/review", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              id: d.id,
              title: d.title,
              kind: quizCtrl.classify(d).cat === "algorithm" ? "algorithm" : "qa",
              answerMode: d.answerMode || "text",
              prompt: parts.visible,
              approach: "",
              reference: parts.answer,
              userAnswer,
              freeform: false,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (data.review) {
              quizCtrl.setStoredReview(d.id, data.review, null);
              if (reviewBody) reviewBody.innerHTML = renderReviewHtml(data.review, null);
              if (reviewStatus) reviewStatus.textContent = data.error || "评审失败";
            } else if (reviewBody) {
              reviewBody.innerHTML = `<p class="review-error">${esc(data.error || `HTTP ${res.status}`)}</p>`;
              if (reviewStatus) reviewStatus.textContent = "失败";
            }
            return;
          }
          quizCtrl.setStoredReview(d.id, data.review, data.meta || null);
          if (reviewBody) reviewBody.innerHTML = renderReviewHtml(data.review, data.meta);
          if (reviewStatus) reviewStatus.textContent = "完成（AI 辅导，非标准分）";
        } catch (err) {
          if (reviewBody) {
            reviewBody.innerHTML = `<p class="review-error">${esc(String(err))}</p>`;
          }
          if (reviewStatus) reviewStatus.textContent = "网络错误";
        } finally {
          ai.disabled = false;
        }
      });
    }
  }

  function renderMain() {
    if (mode() !== "graph") destroyMindmap();

    const el = $("#main");
    if (state.settingsMode) {
      el.innerHTML = renderSettings();
      el.querySelectorAll("[data-theme-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          applyTheme(btn.getAttribute("data-theme-id"));
          render();
        });
      });
      return;
    }
    if (state.rixinMode && rixinCtrl) {
      el.innerHTML = rixinCtrl.renderHtml();
      rixinCtrl.bind(el);
      return;
    }
    if (state.practiceMode && !state.unitId) {
      el.innerHTML = `<div class="empty practice-empty">
        <strong>面试练习</strong>
        <p>正在打开当前分类的首个未答题…若列表为空，请先勾选左侧分类。</p>
      </div>`;
      return;
    }
    const m = mode();

    if (m === "detail") {
      if (!state.unitDetail) {
        // 练习态切题时不拆卡片；仅首次进入才显示加载
        if (state.practiceMode && document.querySelector("#main .detail-wrap.quiz-mode")) {
          return;
        }
        el.innerHTML = `<div class="empty">加载中…</div>`;
        return;
      }
      if (state.unitDetail.error) {
        el.innerHTML = `<div class="kb-toolbar">${backButtonHtml("nav-back-err")}</div><div class="empty">无法读取该知识点（可能是 private 未 unlock）</div>`;
        const errBack = $("#nav-back-err");
        if (errBack) errBack.addEventListener("click", goBack);
        return;
      }
      const d = state.unitDetail;
      // 答题卡仅练习模式；浏览态一律知识卡
      if (state.practiceMode && isInterviewUnit(d)) {
        el.innerHTML = renderQuizDetail(d);
        bindQuizDetail(d);
        requestAnimationFrame(() => {
          document.querySelector("#main .detail-wrap.quiz-mode")?.classList.remove("is-loading");
        });
        return;
      }
      el.innerHTML = renderKnowledgeDetail(d);
      bindKnowledgeDetail();
      requestAnimationFrame(() => enhanceRenderedMarkdown($("#main")));
      return;
    }

    if (m === "graph") {
      destroyMindmap();
      const g = currentGraph();
      if (!g) {
        el.innerHTML = `<div class="empty">图谱未加载</div>`;
        return;
      }
      const focusId = state.graphPath[state.graphPath.length - 1] || g.root_id;
      const focus = (g.nodes || {})[focusId] || {
        title: focusId,
        children: [],
        mounts: [],
        status: "empty",
        blurb: "",
      };
      const statusLabel = { filled: "已有", partial: "部分", empty: "占位" };
      const pathSet = new Set(state.graphPath);
      const viewMode = state.graphViewMode === "tree" ? "tree" : "mindmap";

      function isExpanded(nid) {
        return isGraphNodeExpanded(nid, pathSet, focusId);
      }

      function treeRow(nid, depth) {
        const n = (g.nodes || {})[nid] || {
          id: nid,
          title: nid,
          status: "empty",
          children: [],
          mounts: [],
          blurb: "",
        };
        const kids = n.children || [];
        const mounts = n.mounts || [];
        const hasKids = kids.length > 0;
        const expanded = hasKids && isExpanded(nid);
        const isFocus = nid === focusId;
        const inPath = pathSet.has(nid);
        const st = n.status || "empty";
        const metaBits = [];
        if (hasKids) metaBits.push(`${kids.length} 子类`);
        if (mounts.length) metaBits.push(`${mounts.length} 卡`);
        metaBits.push(statusLabel[st] || st);

        const toggle = hasKids
          ? `<button type="button" class="tree-toggle" data-toggle="${esc(nid)}" aria-label="${
              expanded ? "折叠" : "展开"
            }">${expanded ? "▾" : "▸"}</button>`
          : `<span class="tree-toggle spacer">·</span>`;

        const mountList =
          isFocus && mounts.length
            ? `<ul class="tree-mounts">${mounts
                .map((m) => {
                  const u = state.units.find((x) => x.id === m.unit_id);
                  const title = (u && u.title) || m.unit_id;
                  return `<li><button type="button" class="tree-mount" data-unit="${esc(
                    m.unit_id
                  )}"><span class="tree-mount-role">${esc(m.role || "mount")}</span>${esc(
                    title
                  )}</button></li>`;
                })
                .join("")}</ul>`
            : "";

        const childHtml =
          expanded && hasKids
            ? `<ul class="graph-tree">${kids.map((c) => treeRow(c, depth + 1)).join("")}</ul>`
            : "";

        return `<li class="tree-node status-${esc(st)} ${isFocus ? "is-focus" : ""} ${
          inPath ? "in-path" : ""
        }" style="--depth:${depth}">
          <div class="tree-row">
            ${toggle}
            <button type="button" class="tree-label" data-gnode="${esc(nid)}">
              <span class="tree-title">${esc(n.title || nid)}</span>
              <span class="tree-meta">${esc(metaBits.join(" · "))}</span>
              ${n.blurb && isFocus ? `<span class="tree-blurb">${esc(n.blurb)}</span>` : ""}
            </button>
          </div>
          ${mountList}
          ${childHtml}
        </li>`;
      }

      const rootId = g.root_id || focusId;
      const hint =
        viewMode === "mindmap"
          ? `放射导图：拖拽平移 · 滚轮缩放 · 点击节点 · 绿点=有挂载 · 当前：${esc(
              focus.title || focusId
            )}`
          : `点节点聚焦 · ▾/▸ 展开折叠 · 点挂载卡打开 · 当前：${esc(focus.title || focusId)}`;
      const body =
        viewMode === "mindmap"
          ? `<div class="graph-mindmap-wrap" id="graph-mindmap"></div>`
          : `<div class="graph-tree-wrap">
          <ul class="graph-tree root">${treeRow(rootId, 0)}</ul>
        </div>`;

      const graphBackText =
        state.graphPath.length <= 1 && backTargetLabel() ? backTargetLabel() : "← 返回上一层";
      el.innerHTML = `
        <div class="section-head graph-head">
          <div>
            <h2>${esc(g.title || state.graphId)}</h2>
            <p>${hint}</p>
          </div>
          <div class="graph-actions">
            <div class="graph-view-toggle" role="group" aria-label="图谱视图">
              <button type="button" class="quiz-btn ghost ${
                viewMode === "mindmap" ? "is-active" : ""
              }" id="graph-view-mindmap">导图</button>
              <button type="button" class="quiz-btn ghost ${
                viewMode === "tree" ? "is-active" : ""
              }" id="graph-view-tree">树</button>
            </div>
            <button type="button" class="quiz-btn ghost" id="graph-back">${graphBackText}</button>
          </div>
        </div>
        ${body}`;
      const back = $("#graph-back");
      if (back) back.addEventListener("click", graphGoBack);
      const btnMm = $("#graph-view-mindmap");
      const btnTree = $("#graph-view-tree");
      if (btnMm) btnMm.addEventListener("click", () => setGraphViewMode("mindmap"));
      if (btnTree) btnTree.addEventListener("click", () => setGraphViewMode("tree"));

      if (viewMode === "mindmap") {
        const host = $("#graph-mindmap");
        if (host && globalThis.ChironMindmap) {
          mindmapCtl = globalThis.ChironMindmap.mount(host, {
            graph: g,
            focusId,
            units: state.units,
            onSelectNode: (id) => softFocusGraphNode(id),
            onOpenUnit: (id) => openUnit(id),
          });
        } else if (host) {
          host.innerHTML = `<div class="empty">导图脚本未加载，请刷新页面</div>`;
        }
      } else {
        el.querySelectorAll("[data-toggle]").forEach((b) => {
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleGraphExpand(b.getAttribute("data-toggle"));
          });
        });
        el.querySelectorAll("[data-gnode]").forEach((b) => {
          b.addEventListener("click", () => focusGraphNode(b.getAttribute("data-gnode")));
        });
        bindUnitCards(el);
      }
      return;
    }

    if (m === "graph-catalog") {
      const cards = graphCatalogCards();
      el.innerHTML = `
        <div class="section-head">
          <h2>知识图谱</h2>
          <p>放射导图浏览（可切树状）。点节点聚焦，有挂载可开知识卡。「主题」是标签，不是图谱。</p>
        </div>
        <div class="life-hero">
          <button type="button" class="card cat-pick has-graph" data-gid="life">
            <div class="kicker">人生知识库 · 我的信息体</div>
            <h3>🧭 我的人生</h3>
            <p class="blurb">身 · 心 · 关系 · 职业，加编年时间轴。整个 Chiron 都是人生知识库——这里是我这个人，其他图谱是我的知识资产。</p>
            <span class="count">进入四象限 →</span>
          </button>
          <a class="card cat-pick has-graph" href="${state.base}/static/life-timeline.html" target="_blank" rel="noopener">
            <div class="kicker">编年</div>
            <h3>🕰 时间线</h3>
            <p class="blurb">出生 → 现在 → 2030。点事件看详情，按象限过滤，私密事件带 🔒 标记。</p>
            <span class="count">打开视图 →</span>
          </a>
        </div>
        <div class="grid">
          ${
            cards
              .map(
                (c) => `<button type="button" class="card cat-pick has-graph" data-gid="${esc(c.id)}">
                  <div class="kicker">知识图谱</div>
                  <h3>${esc(c.title)}</h3>
                  <p class="blurb">${esc(c.blurb)}</p>
                  <span class="count">${c.nodeCount} 个节点 · 进入</span>
                </button>`,
              )
              .join("") || `<div class="empty">还没有正式图谱</div>`
          }
        </div>`;
      el.querySelectorAll("[data-gid]").forEach((b) => {
        b.addEventListener("click", () => enterGraph(b.getAttribute("data-gid")));
      });
      return;
    }

    if (m === "categories") {
      const dim = DIMS.find((d) => d.id === state.pickingDim);
      const cats = categoryCards(state.pickingDim);
      const current = state.filters[state.pickingDim];
      el.innerHTML = `
        <div class="section-head">
          <h2>选择${esc(dim ? dim.label : "")}</h2>
          <p>${esc(otherFiltersHint(state.pickingDim))} · ${
            state.pickingDim === "topics"
              ? "仅显示受控中文标签；图谱请点左侧「知识图谱」"
              : "有图谱的分类会进入知识树"
          }</p>
        </div>
        <div class="grid">
          ${
            cats
              .map((c) => {
                const active = current === c.value ? "active" : "";
                const kicker = c.graphId ? "知识图谱" : dim ? dim.label : "";
                return `<button type="button" class="card cat-pick ${active} ${
                  c.graphId ? "has-graph" : ""
                }" data-cat="${esc(c.value)}">
                  <div class="kicker">${esc(kicker)}</div>
                  <h3>${esc(c.title || c.value)}</h3>
                  <p class="blurb">${esc(c.blurb)}</p>
                  <span class="count">${c.graphId ? "进入图谱" : `${c.count} 条`}</span>
                </button>`;
              })
              .join("") || `<div class="empty">该维度下还没有分类</div>`
          }
        </div>`;
      el.querySelectorAll("[data-cat]").forEach((b) => {
        b.addEventListener("click", () => pickCategory(state.pickingDim, b.getAttribute("data-cat")));
      });
      return;
    }

    if (m === "search") {
      const q = state.q.trim();
      const groups = (state.searchResult && state.searchResult.groups) || {
        unit: [],
        node: [],
        graph: [],
      };
      const loading = state.searchLoading && !(state.searchResult && state.searchResult.q === q);
      const err = state.searchResult && state.searchResult.error;
      const section = (key, label, items, renderItem) => {
        if (!items.length && !loading) return "";
        return `<div class="search-group">
          <h3 class="search-group-title">${esc(label)} · ${items.length}</h3>
          <div class="search-hits">${items.map(renderItem).join("") || (loading ? "" : `<div class="empty">无</div>`)}</div>
        </div>`;
      };
      const unitHit = (u) =>
        `<button type="button" class="search-hit" data-stype="unit" data-sid="${esc(u.id)}">
          <span class="search-hit-kicker">知识卡</span>
          <strong>${esc(u.title || u.id)}</strong>
          <span class="search-hit-blurb">${esc(u.blurb || "")}</span>
        </button>`;
      const nodeHit = (n) =>
        `<button type="button" class="search-hit" data-stype="node" data-sid="${esc(n.id)}" data-gid="${esc(n.graph_id || "")}">
          <span class="search-hit-kicker">节点 · ${esc(n.graph_id || "")}</span>
          <strong>${esc(n.title || n.id)}</strong>
          <span class="search-hit-blurb">${esc(n.blurb || "")}</span>
        </button>`;
      const graphHit = (g) =>
        `<button type="button" class="search-hit" data-stype="graph" data-sid="${esc(g.id)}">
          <span class="search-hit-kicker">图谱</span>
          <strong>${esc(g.title || g.id)}</strong>
          <span class="search-hit-blurb">${esc(g.blurb || "")}</span>
        </button>`;
      const total =
        (groups.unit || []).length +
        (groups.node || []).length +
        (groups.graph || []).length;
      el.innerHTML = `
        <div class="section-head">
          <h2>统一检索</h2>
          <p>${
            loading
              ? "检索中…"
              : err
                ? "检索失败，请重试"
                : `「${esc(q)}」· ${total} 条（知识卡 / 节点 / 图谱）`
          }</p>
        </div>
        ${section("graph", "图谱", groups.graph || [], graphHit)}
        ${section("node", "图谱节点", groups.node || [], nodeHit)}
        ${section("unit", "知识卡", groups.unit || [], unitHit)}
        ${
          !loading && !total
            ? `<div class="empty">没有匹配。可换关键词，或从左侧进图谱浏览。</div>`
            : ""
        }`;
      el.querySelectorAll(".search-hit").forEach((b) => {
        b.addEventListener("click", () => {
          openSearchHit({
            type: b.getAttribute("data-stype"),
            id: b.getAttribute("data-sid"),
            graph_id: b.getAttribute("data-gid") || undefined,
          });
        });
      });
      return;
    }

    if (m === "units") {
      const list = filteredUnits();
      const labels = DIMS.filter((d) => state.filters[d.id]).map((d) => `${d.label}:${state.filters[d.id]}`);
      const title = labels.length ? "筛选结果" : "知识点";
      const hint = labels.length
        ? `${labels.join(" · ")} · 点侧栏其他维度可继续叠加`
        : "按维度筛选";
      el.innerHTML = `
        <div class="section-head">
          <h2>${esc(title)}</h2>
          <p>${esc(hint)} · ${list.length} 条</p>
        </div>
        <div class="grid">${list.map(unitCardHtml).join("") || `<div class="empty">没有匹配的知识点</div>`}</div>`;
      bindUnitCards(el);
      return;
    }

    const knowledgeUnits = state.units.filter(
      (u) => !((u.facets || {}).kinds || []).includes("interview")
    );
    const river = state.recent
      .filter((r) => {
        const u = state.units.find((x) => x.id === r.id);
        return !u || !((u.facets || {}).kinds || []).includes("interview");
      })
      .slice(0, 12)
      .map(
        (r) => `<button type="button" class="river-item" data-unit="${esc(r.id)}">
        <time>${esc(fmtTime(r.at))}</time>
        <div>
          <h3>${esc(r.title || r.id)}</h3>
          <p>${esc(r.summary || "更新")}</p>
        </div>
      </button>`
      )
      .join("");

    el.innerHTML = `
      <div class="section-head">
        <h2>成长编年</h2>
        <p>从左侧点维度开始筛选；技术栈下有图谱的分类会进入知识树</p>
      </div>
      <div class="river">${river || `<div class="empty">还没有更新记录</div>`}</div>
      <div class="section-head">
        <h2>全部知识点</h2>
        <p>${knowledgeUnits.length} 条（已隐藏面试题）</p>
      </div>
      <div class="grid">${knowledgeUnits.map(unitCardHtml).join("")}</div>`;
    bindUnitCards(el);
  }

  function renderNavActive() {
    const set = (sel, on) => {
      const el = $(sel);
      if (el) el.classList.toggle("active", !!on);
    };
    set("#btn-practice", state.practiceMode);
    set("#btn-rixin-today", state.rixinMode && state.rixinView !== "manage");
    set("#btn-rixin-week", state.rixinMode && state.rixinView === "manage");
    set("#btn-settings", state.settingsMode);
  }

  function render() {
    const browse = $("#browse-side");
    const practice = $("#practice-side");
    if (browse) browse.classList.toggle("hidden", state.practiceMode);
    if (practice) practice.classList.toggle("hidden", !state.practiceMode);
    document.getElementById("shell")?.classList.toggle("practice-on", state.practiceMode);
    document.getElementById("shell")?.classList.toggle("settings-on", state.settingsMode);
    applySidebarClass();
    if (!state.practiceMode) {
      renderDimNav();
      renderFilters();
    }
    renderNavActive();
    renderCrumb();
    renderMain();
    if (state.practiceMode && quizCtrl) quizCtrl.renderAll();
    setHash();
    const q = $("#q");
    if (q && !state.practiceMode && q.value !== state.q) q.value = state.q;
    if (q) q.closest(".search-wrap")?.classList.toggle("hidden", state.practiceMode);
  }

  function bindShellChrome() {
    $("#brand-btn")?.addEventListener("click", goHome);
    $("#btn-collapse")?.addEventListener("click", () => setSidebarCollapsed(true));
    $("#btn-expand")?.addEventListener("click", () => setSidebarCollapsed(false));
    $("#btn-practice")?.addEventListener("click", enterPractice);
    $("#btn-settings")?.addEventListener("click", enterSettings);
    $("#btn-rixin-today")?.addEventListener("click", () => {
      if (!rixinCtrl) return;
      enterRixin("today");
    });
    $("#btn-rixin-week")?.addEventListener("click", () => {
      if (!rixinCtrl) return;
      enterRixin("manage");
    });
    $("#backdrop")?.addEventListener("click", () => setSidebarCollapsed(true));
    $("#q")?.addEventListener("input", (e) => {
      state.q = e.target.value;
      state.pickingDim = null;
      if (state.unitId) return;
      scheduleUnifiedSearch();
      render();
    });
    document.addEventListener("keydown", (e) => {
      if (state.rixinMode && rixinCtrl) rixinCtrl.onKey(e);
      const tag = e.target && e.target.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA";
      if (e.key === "[" && !e.metaKey && !e.ctrlKey && !typing) {
        setSidebarCollapsed(!state.sidebarCollapsed);
      }
      if (state.practiceMode && quizCtrl && !typing && !e.metaKey && !e.ctrlKey) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          quizCtrl.goRelative(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          quizCtrl.goRelative(1);
        }
      }
    });
    window.addEventListener("resize", () => applySidebarClass());
    // 兜底：未 preventDefault 的 #u= 蓝链也能开卡（setHash 用 replaceState，不触发此事件）
    window.addEventListener("hashchange", () => {
      const raw = location.hash.replace(/^#/, "");
      if (!raw) return;
      const p = new URLSearchParams(raw);
      const u = p.get("u");
      if (u && u !== state.unitId) openUnit(u);
    });
  }

  async function boot() {
    const path = location.pathname.replace(/\/$/, "") || "";
    const m = path.match(/^(.*\/c\/[^/]+)/);
    state.base = m ? m[1] : "";
    applyTheme(readStoredTheme());
    readHash();
    // 触控壳强制收起，并立刻挂 chrome —— 勿等 API（Tailscale 慢时否则侧栏可见点不动）
    if (isMobileShell()) state.sidebarCollapsed = true;
    applySidebarClass();
    rixinCtrl = window.ChironRixin.createController({
      base: () => state.base,
      rerender: () => render(),
      setRixinView: (v) => {
        /* 页内周历仍属侧栏今日；仅 manage 切换侧栏高亮 */
        state.rixinView = v === "manage" ? "manage" : "today";
      },
      openUnit: (uid) => {
        if (uid) openUnit(uid);
      },
      openGraphNode: (graphId, nodeId) => {
        pushOrigin();
        state.rixinMode = false;
        state.practiceMode = false;
        state.graphId = graphId || null;
        state.graphPath = nodeId ? [nodeId] : [];
        state.pickingDim = null;
        state.unitId = null;
        state.unitDetail = null;
        if (graphId && nodeId) {
          const g = (state.graphs.graphs || {})[graphId];
          if (g && g.root_id && nodeId !== g.root_id) {
            state.graphPath = [g.root_id, nodeId];
          }
        }
        revealMainAfterNav();
        render();
      },
    });
    bindShellChrome();
    const mainEl = $("#main");
    if (mainEl) mainEl.innerHTML = `<div class="empty">加载中…</div>`;

    const [catalog, facets, recent, graphs] = await Promise.all([
      api("/api/units"),
      api("/api/facets"),
      api("/api/recent"),
      api("/api/graphs").catch(() => ({ graphs: {}, facet_bindings: {}, list: [] })),
    ]);
    state.units = catalog.units || [];
    // New API: { index, taxonomy }; keep backward compat with bare by-facet map
    if (facets && facets.index) {
      state.byFacet = facets.index || {};
      state.taxonomy = facets.taxonomy || {};
    } else {
      state.byFacet = facets || {};
      state.taxonomy = {};
    }
    state.recent = Array.isArray(recent) ? recent : recent.items || [];
    state.graphs = graphs || { graphs: {}, facet_bindings: {}, list: [] };
    // restore graph path root if missing after load
    if (state.graphId && !state.graphPath.length) {
      const g = (state.graphs.graphs || {})[state.graphId];
      if (g && g.root_id) state.graphPath = [g.root_id];
    }
    quizCtrl = window.ChironQuiz.createController({
      getUnits: () => state.units,
      getCurrentId: () => state.unitId,
      openUnit: (id) => openUnit(id),
      clearUnit: () => clearUnit(),
      exitPractice: () => exitPractice(),
    });
    quizCtrl.bindChrome();

    if (state.q.trim()) scheduleUnifiedSearch();

    if (state.rixinMode && rixinCtrl) {
      const bootR =
        state.rixinView === "manage"
          ? rixinCtrl.enterManage()
          : state._rixinOpenWeek
            ? rixinCtrl.enterWeek()
            : rixinCtrl.enterToday();
        state._rixinOpenWeek = false;
      bootR.then(() => render()).catch((err) => {
        $("#main").innerHTML = `<div class="empty">日新加载失败：${esc(err.message || err)}</div>`;
      });
    } else if (state.practiceMode && !state.unitId && quizCtrl) {
      quizCtrl.openFirstUnanswered(null);
    } else if (state.unitId) openUnit(state.unitId);
    else render();
  }

  boot().catch((err) => {
    $("#main").innerHTML = `<div class="empty">加载失败：${esc(err.message || err)}</div>`;
  });
})();
