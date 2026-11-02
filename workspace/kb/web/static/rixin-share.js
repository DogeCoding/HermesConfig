/**
 * 日新分享卡 · 方案 A「朱砂日新」
 * 导出尺寸：iPhone 17 Pro Max 1320×2868（@3x of 440×956）
 */
(function (global) {
  const W = 1320;
  const H = 2868;
  const SAFE_TOP = 62 * 3;
  const SAFE_BOTTOM = 34 * 3;
  const PAD_X = 36 * 3;
  const Cinnabar = "#c8432b";
  const Ink = "#f2ebe3";

  function trunc(s, n) {
    s = String(s || "").trim();
    if (s.length <= n) return s;
    return s.slice(0, n - 1) + "…";
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function moodLabel(v) {
    return ({ 1: "很差", 2: "偏低", 3: "一般", 4: "不错", 5: "很好" }[v] || "—");
  }
  function moodFace(v) {
    return ({ 1: "😞", 2: "😕", 3: "😐", 4: "🙂", 5: "😄" }[v] || "·");
  }

  /** @param {object} day enrich_day 结果 @param {object} stats */
  function paint(day, stats) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const m = (day && day.metrics) || {};
    const leisure = (day && day.leisure) || {};

    // background
    const g = ctx.createLinearGradient(0, 0, W * 0.2, H);
    g.addColorStop(0, "#1a1714");
    g.addColorStop(0.55, "#0e0d0c");
    g.addColorStop(1, "#14110f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // cinnabar glow
    const rg = ctx.createRadialGradient(W * 0.85, 0, 40, W * 0.85, 80, W * 0.7);
    rg.addColorStop(0, "rgba(200,67,43,0.28)");
    rg.addColorStop(1, "rgba(200,67,43,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    // decorative ring
    ctx.strokeStyle = "rgba(200,67,43,0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W + 40, SAFE_TOP + 280, 320, 0, Math.PI * 2);
    ctx.stroke();

    let y = SAFE_TOP + 24;
    const x = PAD_X;
    const contentW = W - PAD_X * 2;

    ctx.fillStyle = Cinnabar;
    ctx.font = "600 36px 'DM Sans', 'PingFang SC', sans-serif";
    ctx.letterSpacing = "8px";
    ctx.fillText("RIXIN · 日新", x, y);
    y += 54;

    ctx.fillStyle = "rgba(242,235,227,0.65)";
    ctx.font = "400 42px 'Noto Serif SC', 'Songti SC', serif";
    ctx.fillText(String((day && day.label_date) || day.date || ""), x, y);
    y += 90;

    // mood
    const mood = m.mood;
    ctx.font = "84px sans-serif";
    ctx.fillText(moodFace(mood), x, y);
    ctx.fillStyle = Ink;
    ctx.font = "600 54px 'Noto Serif SC', 'Songti SC', serif";
    ctx.fillText(mood != null ? `${moodLabel(mood)}的一天` : "这一天", x + 110, y - 18);
    ctx.fillStyle = "rgba(242,235,227,0.5)";
    ctx.font = "400 36px 'PingFang SC', sans-serif";
    const wake = m.wake ? `${m.wake} 起` : "";
    const streak = (stats && stats.streak) || 0;
    ctx.fillText([wake, streak ? `连续第 ${streak} 天` : ""].filter(Boolean).join(" · ") || " ", x + 110, y + 28);
    y += 110;

    // quote
    const note = trunc(day && day.note, 48);
    if (note) {
      ctx.fillStyle = Ink;
      ctx.font = "600 72px 'Noto Serif SC', 'Songti SC', serif";
      const lines = wrapText(ctx, `「${note}`, contentW, 3);
      lines.forEach((ln, i) => {
        ctx.fillText(ln, x, y + i * 96);
      });
      y += lines.length * 96 + 40;
    }

    // stats boxes
    const done = day.done || 0;
    const total = day.total || 0;
    const boxes = [
      { b: total ? `${done}/${total}` : "—", s: "清单" },
      { b: String(m.apply || 0), s: "投递" },
      { b: m.fitness_min ? `${m.fitness_min}′` : "0′", s: "运动" },
    ];
    const gap = 24;
    const bw = (contentW - gap * 2) / 3;
    boxes.forEach((bx, i) => {
      const bx0 = x + i * (bw + gap);
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      ctx.strokeStyle = "rgba(242,235,227,0.08)";
      ctx.lineWidth = 2;
      roundRect(ctx, bx0, y, bw, 140, 28);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = Ink;
      ctx.font = "600 64px 'DM Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(bx.b, bx0 + bw / 2, y + 78);
      ctx.fillStyle = "rgba(242,235,227,0.45)";
      ctx.font = "400 28px 'PingFang SC', sans-serif";
      ctx.fillText(bx.s, bx0 + bw / 2, y + 118);
      ctx.textAlign = "left";
    });
    y += 180;

    // todos
    ctx.fillStyle = "rgba(242,235,227,0.4)";
    ctx.font = "500 30px 'DM Sans', 'PingFang SC', sans-serif";
    ctx.fillText("今日做成", x, y);
    y += 36;
    const todos = ((day && day.todos) || []).filter((t) => t.done).slice(0, 4);
    const show = todos.length
      ? todos
      : ((day && day.todos) || []).slice(0, 4);
    show.forEach((t) => {
      y += 18;
      ctx.strokeStyle = "rgba(242,235,227,0.35)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + 16, y - 12, 14, 0, Math.PI * 2);
      ctx.stroke();
      if (t.done) {
        ctx.fillStyle = Cinnabar;
        ctx.beginPath();
        ctx.arc(x + 16, y - 12, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = Ink;
      ctx.font = "400 42px 'PingFang SC', 'Noto Serif SC', sans-serif";
      ctx.fillText(trunc(t.title, 22), x + 48, y);
      y += 36;
      ctx.strokeStyle = "rgba(128,128,128,0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + contentW, y);
      ctx.stroke();
      y += 16;
    });

    // leisure one-liner
    const leisureBits = [];
    if (leisure.drama_title) leisureBits.push(`剧《${trunc(leisure.drama_title, 16)}》`);
    if (leisure.game_title) {
      const gm = m.game_min ? ` ${m.game_min}′` : "";
      leisureBits.push(`游戏《${trunc(leisure.game_title, 14)}》${gm}`);
    } else if (m.game_min) {
      leisureBits.push(`游戏 ${m.game_min}′`);
    }
    if (leisureBits.length) {
      y += 28;
      ctx.fillStyle = "rgba(242,235,227,0.7)";
      ctx.font = "400 36px 'PingFang SC', sans-serif";
      ctx.fillText(`娱乐 · ${leisureBits.join(" · ")}`, x, y);
    }

    // footer seal
    const footerY = H - SAFE_BOTTOM - 40;
    ctx.fillStyle = "rgba(242,235,227,0.4)";
    ctx.font = "400 32px 'PingFang SC', sans-serif";
    ctx.fillText(day.all_done ? "落印日 · 不晒私密" : "待落印 · 继续向前", x, footerY);

    const sealSize = 216;
    const sx = W - PAD_X - sealSize;
    const sy = footerY - sealSize + 40;
    ctx.save();
    ctx.translate(sx + sealSize / 2, sy + sealSize / 2);
    ctx.rotate((-8 * Math.PI) / 180);
    ctx.fillStyle = day.all_done ? Cinnabar : "rgba(200,67,43,0.25)";
    ctx.strokeStyle = day.all_done ? "#a83622" : "rgba(200,67,43,0.45)";
    ctx.lineWidth = 6;
    roundRect(ctx, -sealSize / 2, -sealSize / 2, sealSize, sealSize, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = day.all_done ? "#f7e8e2" : "rgba(247,232,226,0.55)";
    ctx.font = "600 72px 'ZCOOL XiaoWei', 'Noto Serif SC', 'Songti SC', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("日新", 0, 4);
    ctx.restore();

    return canvas;
  }

  function wrapText(ctx, text, maxW, maxLines) {
    const chars = Array.from(text);
    const lines = [];
    let cur = "";
    for (const ch of chars) {
      const trial = cur + ch;
      if (ctx.measureText(trial).width > maxW && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = trial;
      }
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    if (lines.length === maxLines && chars.join("").length > lines.join("").length) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = trunc(last, Math.max(2, last.length - 1));
    }
    return lines;
  }

  async function shareDay(day, stats) {
    const canvas = paint(day, stats);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    if (!blob) throw new Error("无法生成图片");
    const name = `rixin-${(day && day.date) || "day"}.png`;
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: "日新",
        text: (day && day.note) || "今日日新",
      });
      return { mode: "share" };
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { mode: "download" };
  }

  function previewDataUrl(day, stats) {
    return paint(day, stats).toDataURL("image/png");
  }

  global.ChironRixinShare = { shareDay, previewDataUrl, paint, SIZE: { W, H } };
})(window);
