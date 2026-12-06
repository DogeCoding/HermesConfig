# Hermes / shared agent notes

## Agent Skills（跨 Cursor / Claude Code / Codex / Pi）

- **详细手册（对照用）**：Chiron `chr_9a228997ce` → http://127.0.0.1:9120/c/k6d4vfv8/ （搜 vercel skills / 打开该 unit）
- **唯一管理器**：`npx skills`（[vercel-labs/skills](https://github.com/vercel-labs/skills) / [skills.sh](https://www.skills.sh)）
- **全局安装**：`npx skills add <source> -g -a cursor -a claude-code -a codex -a pi -y`（或 `-a '*'`）
- **列表 / 卸载 / 更新**：`npx skills ls -g` · `npx skills remove --global <name>` · `npx skills update -g`
- Shell alias（`~/.zshrc`）：`skills` / `skills-ls`；PATH 优先 `~/.hermes/node`（Node 26）
- Cursor rule：`.cursor/rules/agent-skills.mdc`；Playbook：`~/CursorWorkspace/docs/PROJECT-PLAYBOOK.md` §6
- **REA**（逆向 MCP）：Cursor 已接 `~/.cursor/mcp.json` → `rea`；Skill `reverse-engineer-anything` 在 `~/.agents/skills/`。刷新：`PATH="$HOME/.hermes/node/bin:$PATH" npx rea-agents@latest setup --client cursor -y`。原生反编译需另配 Hopper/Ghidra（可选）

## Knowledge deposit (Chiron)

- **唯一真源**: `/Users/graves/Data/Chiron`（禁止写 MyBlogData / 禁止回流）
- Contract: `AGENT-CONTRACT.md`
- Markdown vault: `content/<graph-id>/`
- Units: `units/<id>/`（`body.path` → content 或 `unit.md`）
- Indexes: `scripts/rebuild-indexes.sh`；launchd `ai.chiron.index-watch`
- Sync graph vault: `scripts/sync-graph-content.py`
- Web: `http://127.0.0.1:9120/c/k6d4vfv8/`

## Documentation spine

- 长期产品：`docs/PRODUCT.md` + 架构要点 + Chiron 图谱（Playbook §0.3）
- 产品索引：`~/CursorWorkspace/docs/产品目录.md`
- Hermes 本仓总览：`docs/PRODUCT.md`；图谱 `hermes`
- Rule：`documentation-spine.mdc`（alwaysApply）
