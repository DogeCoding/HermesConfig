#!/usr/bin/env bash
# 为新 agentId 初始化 workspace-<id> 下的记忆与上下文模板（Hermes 对齐层）
set -euo pipefail
AGENT_ID="${1:?用法: $0 <agentId>}"
ROOT="${OPENCLAW_HOME:-$HOME/.openclaw}"
WS="$ROOT/workspace-$AGENT_ID"
TEMPLATE="$ROOT/org/templates/agent-workspace"
mkdir -p "$WS/memory"
if [[ ! -f "$WS/AGENTS.md" ]]; then
  echo "错误: 不存在 $WS/AGENTS.md — 请先创建 workspace 并配置 openclaw.json agents.list" >&2
  exit 1
fi
if [[ ! -f "$WS/MEMORY.md" ]]; then
  sed "s/<AGENT_ID>/$AGENT_ID/g" "$TEMPLATE/MEMORY.md" >"$WS/MEMORY.md"
  echo "已写入 $WS/MEMORY.md"
fi
if [[ ! -f "$WS/CONTEXT.md" ]]; then
  cp "$TEMPLATE/CONTEXT.md" "$WS/CONTEXT.md"
  echo "已写入 $WS/CONTEXT.md"
fi
if [[ ! -f "$WS/RETRO.md" ]]; then
  cp "$TEMPLATE/RETRO.md" "$WS/RETRO.md"
  echo "已写入 $WS/RETRO.md"
fi
touch "$WS/memory/.gitkeep" 2>/dev/null || true
echo "完成: $WS（请检查并 hand-edit CONTEXT.md 项目表）"
