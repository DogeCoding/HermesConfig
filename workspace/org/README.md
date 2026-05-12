# 共享任务目录

新建任务：复制 `tasks/TASK-TEMPLATE.md` 为 `TASK-<YYYYMMDD>-<slug>.md`

建议字段：

- `owner`（枢衡为 `main`） `phase` `phase_transitions` `last_activity_iso` `status`
- `assignees` `cost_notes` `capability_gap`（绳墨） `sibo_status` `halt`

止损与自动推进见 **`AUTOPILOT.md`**；一键停止：`scripts/stop.sh`；备份：`scripts/backup.sh`。

整体编排、Harness 工程与 Meta-Harness 对齐的设计说明见 **`HARNESS-OPENCLAW-DESIGN.md`**（与 **`RUNBOOK.md`** 配套）。

小说创作（枢衡入口 / 剧绎执行、可嵌套影视 S2 与 VPP）：**`WORKFLOW-NOVEL-CREATION.md`**；执行技能 **`../workspace/skills/novel-creation-harness/SKILL.md`**。

剧绎扩展读与写闸（枢衡 / 主人审批）：**`POLICY-JUYI-WRITE-GATE.md`**（与 `openclaw.json` 中 **`agents.list` → `juyi`** 配置一致）。

Hermes 对齐层：**`HERMES-MEMORY-CONTRACT.md`** · 会话/记忆治理 **`MEMORY-GOVERNANCE.md`** · 周索引产物 **`MEMORY-INDEX-WEEKLY.md`**（脚本 `scripts/collect-memory-index.sh`）· 子会话 **`RUNBOOK-SPAWN.md`** · 技能元数据模板 **`templates/skill-SKILLFRONTMATTER.md`**。
