/**
 * Chiron radial mindmap (scheme B) — reads graph.nodes / children / mounts.
 * Zero deps; mount under KB http origin.
 */
(function (global) {
  function buildTree(graph) {
    const nodes = graph.nodes || {};
    const rootId = graph.root_id || Object.keys(nodes)[0];
    function walk(id) {
      const n = nodes[id] || { id, title: id, children: [], mounts: [], blurb: "" };
      return {
        id,
        title: n.title || id,
        blurb: n.blurb || "",
        status: n.status || "empty",
        mounts: n.mounts || [],
        children: (n.children || []).map(walk),
      };
    }
    return walk(rootId);
  }

  function flatten(node, depth, angle, spread, list) {
    list.push({
      data: node,
      depth,
      angle,
      r: depth === 0 ? 0 : 88 + depth * 112,
      x: 0,
      y: 0,
      pulse: Math.random() * Math.PI * 2,
    });
    const kids = node.children || [];
    if (!kids.length) return;
    const start = angle - spread / 2;
    const step = kids.length <= 1 ? 0 : spread / (kids.length - 1);
    kids.forEach((k, i) => {
      const a = kids.length === 1 ? angle : start + step * i;
      const childSpread = Math.max(0.32, spread / Math.max(kids.length, 1.55));
      flatten(k, depth + 1, a, childSpread, list);
    });
  }

  function layout(tree) {
    const list = [];
    flatten(tree, 0, -Math.PI / 2, Math.PI * 1.6, list);
    list.forEach((n) => {
      n.x = Math.cos(n.angle) * n.r;
      n.y = Math.sin(n.angle) * n.r;
    });
    return list;
  }

  /**
   * @param {HTMLElement} container
   * @param {{
   *   graph: object,
   *   focusId?: string,
   *   onSelectNode?: (id: string) => void,
   *   onOpenUnit?: (unitId: string) => void,
   * }} opts
   */
  function mount(container, opts) {
    const graph = opts.graph;
    if (!graph) return { destroy() {}, setFocus() {}, resize() {} };

    container.innerHTML = "";
    container.classList.add("mm-root");

    const stage = document.createElement("div");
    stage.className = "mm-stage";
    const canvas = document.createElement("canvas");
    canvas.className = "mm-canvas";
    const hud = document.createElement("div");
    hud.className = "mm-hud";
    hud.innerHTML = `
      <button type="button" data-mm="reset">复位</button>
      <button type="button" data-mm="in">放大</button>
      <button type="button" data-mm="out">缩小</button>`;
    stage.appendChild(canvas);
    stage.appendChild(hud);

    const side = document.createElement("aside");
    side.className = "mm-side";
    side.innerHTML = `
      <div class="mm-pill">思维导图</div>
      <h3 class="mm-side-title"></h3>
      <div class="mm-side-id"></div>
      <p class="mm-side-blurb"></p>
      <div class="mm-side-mounts"></div>
      <button type="button" class="mm-cta" hidden>打开知识卡</button>
      <p class="mm-hint">拖拽平移 · 滚轮缩放 · 点击节点聚焦 · 有挂载时可打开知识卡</p>`;

    container.appendChild(stage);
    container.appendChild(side);

    const titleEl = side.querySelector(".mm-side-title");
    const idEl = side.querySelector(".mm-side-id");
    const blurbEl = side.querySelector(".mm-side-blurb");
    const mountsEl = side.querySelector(".mm-side-mounts");
    const cta = side.querySelector(".mm-cta");

    const ctx = canvas.getContext("2d");
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    let tree = buildTree(graph);
    let nodes = layout(tree);
    let view = { x: 0, y: 0, scale: 1 };
    let drag = null;
    let focusId = opts.focusId || tree.id;
    let selectedId = focusId;
    let raf = 0;
    let alive = true;

    function findData(id) {
      const stack = [tree];
      while (stack.length) {
        const n = stack.pop();
        if (n.id === id) return n;
        (n.children || []).forEach((c) => stack.push(c));
      }
      return tree;
    }

    function paintSide(id) {
      const n = findData(id);
      selectedId = id;
      titleEl.textContent = n.title;
      idEl.textContent = n.id;
      blurbEl.textContent = n.blurb || "（无简介）";
      const mounts = n.mounts || [];
      if (mounts.length) {
        mountsEl.innerHTML =
          `<div class="mm-mount-label">挂载 ${mounts.length}</div>` +
          mounts
            .map((m) => {
              const u = (opts.units || []).find((x) => x.id === m.unit_id);
              const t = (u && u.title) || m.unit_id;
              return `<button type="button" class="mm-mount" data-unit="${m.unit_id}">${t}</button>`;
            })
            .join("");
        cta.hidden = false;
        cta.textContent =
          mounts.length === 1 ? "打开知识卡" : `打开首个知识卡（共 ${mounts.length}）`;
        cta.onclick = () => {
          if (opts.onOpenUnit) opts.onOpenUnit(mounts[0].unit_id);
        };
      } else {
        mountsEl.innerHTML = `<div class="mm-mount-label">尚无挂载知识卡</div>`;
        cta.hidden = true;
        cta.onclick = null;
      }
      mountsEl.querySelectorAll("[data-unit]").forEach((b) => {
        b.addEventListener("click", () => {
          if (opts.onOpenUnit) opts.onOpenUnit(b.getAttribute("data-unit"));
        });
      });
    }

    function resize() {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(280, rect.width);
      const h = Math.max(320, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function worldFromEvent(e) {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cx = canvas.clientWidth / 2 + view.x;
      const cy = canvas.clientHeight / 2 + view.y;
      return {
        x: (sx - cx) / view.scale,
        y: (sy - cy) / view.scale,
      };
    }

    function hitTest(wx, wy) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const rad = n.depth === 0 ? 46 : n.depth === 1 ? 34 : 28;
        const dx = wx - n.x;
        const dy = wy - n.y;
        if (dx * dx + dy * dy <= rad * rad) return n;
      }
      return null;
    }

    function readPalette() {
      const s = getComputedStyle(document.documentElement);
      const g = (name, fb) => {
        const v = s.getPropertyValue(name).trim();
        return v || fb;
      };
      return {
        ring: g("--info-line", "rgba(110,203,255,0.35)"),
        edge0: g("--mm-node-stroke-active", "#6ecbff"),
        edge1: g("--mm-node-root", "#b388ff"),
        pulse: g("--mm-edge", "rgba(125,255,168,0.85)"),
        fill: g("--mm-node-fill", "rgba(18,24,36,0.96)"),
        fillActive: g("--mm-node-fill-active", "rgba(110,203,255,0.22)"),
        stroke: g("--mm-node-stroke", "rgba(110,203,255,0.65)"),
        strokeActive: g("--mm-node-stroke-active", "#6ecbff"),
        root: g("--mm-node-root", "#b388ff"),
        text: g("--mm-node-text", "#eef2f8"),
        mount: g("--mm-mount-dot", "#7dffa8"),
      };
    }

    let palette = readPalette();
    const onTheme = () => {
      palette = readPalette();
    };
    document.documentElement.addEventListener("chiron:theme", onTheme);

    function drawFrame(now) {
      if (!alive) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const p = palette;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2 + view.x, h / 2 + view.y);
      ctx.scale(view.scale, view.scale);

      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(0, 0, 88 + ring * 112, 0, Math.PI * 2);
        ctx.strokeStyle = p.ring;
        ctx.globalAlpha = 0.25 + ring * 0.08;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      const byId = {};
      nodes.forEach((n) => {
        byId[n.data.id] = n;
      });
      nodes.forEach((n) => {
        (n.data.children || []).forEach((c) => {
          const child = byId[c.id];
          if (!child) return;
          const grad = ctx.createLinearGradient(n.x, n.y, child.x, child.y);
          grad.addColorStop(0, p.edge0);
          grad.addColorStop(1, p.edge1);
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.quadraticCurveTo(
            (n.x + child.x) * 0.15,
            (n.y + child.y) * 0.15,
            child.x,
            child.y,
          );
          ctx.strokeStyle = grad;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
          const t = (now / 1300 + n.pulse) % 1;
          const px = n.x + (child.x - n.x) * t;
          const py = n.y + (child.y - n.y) * t;
          ctx.beginPath();
          ctx.arc(px, py, 2.1, 0, Math.PI * 2);
          ctx.fillStyle = p.pulse;
          ctx.fill();
        });
      });

      nodes.forEach((n) => {
        const active = n.data.id === selectedId;
        const onPath = n.data.id === focusId;
        const rad = n.depth === 0 ? 48 : n.depth === 1 ? 36 : 29;
        const glow = 8 + Math.sin(now / 420 + n.pulse) * 3;
        ctx.beginPath();
        ctx.arc(n.x, n.y, rad + (active ? 5 : 0), 0, Math.PI * 2);
        ctx.fillStyle = active ? p.fillActive : p.fill;
        ctx.fill();
        ctx.shadowColor = active || onPath ? p.strokeActive : n.depth === 0 ? p.root : p.strokeActive;
        ctx.shadowBlur = active ? 26 : glow;
        ctx.lineWidth = active ? 2.4 : onPath ? 2 : 1.4;
        ctx.strokeStyle = active
          ? p.strokeActive
          : n.depth === 0
            ? p.root
            : p.stroke;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = p.text;
        ctx.font = `${n.depth === 0 ? "650" : "500"} ${
          n.depth === 0 ? 14 : 12
        }px "PingFang SC", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        let label = n.data.title || n.data.id;
        if (ctx.measureText(label).width > rad * 1.75 && label.length > 6) {
          label = label.slice(0, 5) + "…";
        }
        ctx.fillText(label, n.x, n.y);
        if ((n.data.mounts || []).length) {
          ctx.beginPath();
          ctx.arc(n.x + rad * 0.72, n.y - rad * 0.72, 5, 0, Math.PI * 2);
          ctx.fillStyle = p.mount;
          ctx.fill();
        }
      });

      ctx.restore();
      raf = requestAnimationFrame(drawFrame);
    }

    canvas.addEventListener("pointerdown", (e) => {
      const wpt = worldFromEvent(e);
      const hit = hitTest(wpt.x, wpt.y);
      if (hit) {
        selectedId = hit.data.id;
        focusId = hit.data.id;
        paintSide(hit.data.id);
        if (opts.onSelectNode) opts.onSelectNode(hit.data.id);
        return;
      }
      drag = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) {
        const wpt = worldFromEvent(e);
        canvas.style.cursor = hitTest(wpt.x, wpt.y) ? "pointer" : "grab";
        return;
      }
      view.x = drag.vx + (e.clientX - drag.px);
      view.y = drag.vy + (e.clientY - drag.py);
    });
    canvas.addEventListener("pointerup", () => {
      drag = null;
    });
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        view.scale = Math.min(2.5, Math.max(0.4, view.scale * factor));
      },
      { passive: false },
    );

    hud.querySelector('[data-mm="reset"]').onclick = () => {
      view = { x: 0, y: 0, scale: 1 };
    };
    hud.querySelector('[data-mm="in"]').onclick = () => {
      view.scale = Math.min(2.5, view.scale * 1.15);
    };
    hud.querySelector('[data-mm="out"]').onclick = () => {
      view.scale = Math.max(0.4, view.scale / 1.15);
    };

    const onWinResize = () => resize();
    window.addEventListener("resize", onWinResize);

    paintSide(selectedId);
    resize();
    raf = requestAnimationFrame(drawFrame);

    return {
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        document.documentElement.removeEventListener("chiron:theme", onTheme);
        window.removeEventListener("resize", onWinResize);
        container.classList.remove("mm-root");
        container.innerHTML = "";
      },
      setFocus(id) {
        if (!id) return;
        focusId = id;
        selectedId = id;
        paintSide(id);
      },
      resize,
    };
  }

  global.ChironMindmap = { mount };
})(typeof window !== "undefined" ? window : globalThis);
