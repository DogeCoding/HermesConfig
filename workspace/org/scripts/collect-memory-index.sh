#!/usr/bin/env bash
# Hermes 对齐：汇总近 30 天内各岗 workspace*/memory/*.md 片段 → org/MEMORY-INDEX-WEEKLY.md
# 由 cron systemEvent 调用；纯本机文件，不调用模型。
set -euo pipefail
ROOT="${OPENCLAW_HOME:-$HOME/.openclaw}"
OUT="$ROOT/org/MEMORY-INDEX-WEEKLY.md"
TMP="${OUT}.tmp"
mkdir -p "$(dirname "$OUT")"
count=0
{
  echo "# MEMORY-INDEX-WEEKLY（自动生成）"
  echo ""
  echo "- **生成时间**：$(date 2>/dev/null || true)"
  echo "- **用途**：枢衡与各岗合并周记忆前的**索引**；合并时须 \`read\` 原文，禁止凭本文件臆造。"
  echo ""
  if ! command -v find >/dev/null 2>&1; then
    echo "_（find 不可用）_"
  else
    found_any=false
    while IFS= read -r f; do
      [[ -n "$f" && -f "$f" ]] || continue
      found_any=true
      count=$((count + 1))
      echo "## \`$f\`"
      echo ""
      echo '```'
      head -n 12 "$f" | sed 's/^/ /'
      echo '```'
      echo ""
    done < <(find "$ROOT" \( -path "$ROOT/workspace/memory/*.md" -o -path "$ROOT/workspace-*/memory/*.md" \) -type f -mtime -30 2>/dev/null | LC_ALL=C sort -u)
    if [[ "$found_any" == "false" ]]; then
      echo "_本周未找到匹配的 memory/*.md（或 find 被沙箱限制）。_"
    fi
  fi
} >"$TMP"
mv -f "$TMP" "$OUT"
echo "[collect-memory-index] wrote $OUT (files=$count)"
