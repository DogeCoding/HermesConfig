---
id: TASK-YYYYMMDD-slug
status: draft
phase: 1
owner: main
assignees: []
phase_transitions: 0
last_activity_iso: ""
tokens_logged: 0
halt: false
spin_guard: true
handoff_from: ""
handoff_to: ""
# 可选：与影视生产平台（VPP）对齐，便于审计与 harness-runs 索引
vpp_project_id: ""
vpp_run_id: ""
---

# 标题

## 平台关联（可选 · VPP）

与 `film-projects/video-production-platform` 相关时填写；无则写「无」。

| 字段 | 说明 |
|------|------|
| **vpp_project_id** | 平台项目 UUID 或前端可见 ID（与 YAML 头一致） |
| **vpp_run_id** | 某次 Run ID（若本任务对应一次管道执行） |

- **vpp_project_id**:
- **vpp_run_id**:
- **深链备注**（可选）:

## 上下文

## 多岗交接（正式需求须填；无交接写「无」并说明）

| 字段 | 说明 |
|------|------|
| **handoff_from** | 上一步 `agentId`（如 `main` / `jifu` / `shengmo` / `jiangzuo`） |
| **handoff_to** | 本步负责 `agentId` |
| **artifact_paths** | 产出路径，**一行一个绝对路径**（`read`/`edit`/`exec` **禁用 `~`**） |
| **blocking_question** | 阻塞问题；**空**表示可继续 |

- **handoff_from**:
- **handoff_to**:
- **artifact_paths**:
  - 
- **blocking_question**:

## 阶段推进记录

（每次改 `phase` 须：`phase_transitions += 1`，更新 `last_activity_iso`；先读 `../control.json`，`halt=true` 则禁止推进。）

## capability_gap（绳墨填）

- 社区/ClawHub/GitHub 检索摘要；已发现 Skills 或 CLI；若无，降本路径建议（脚本/小模型等）。

## paste_block_for_jiangzuo（绳墨填，阶段 4 结束前）

**枢衡向匠作/丹青等执行岗派单时须原样粘贴本块，勿仅口头转述。**

```markdown
（示例：建议命令顺序、需安装的 skill、环境变量提示、禁止事项——如禁止用 fast_push 冒充新闻推送完成、禁止未跑验收即宣称已送达飞书）
```

## skills_sync（绳墨勾选）

- [ ] 已确认：涉及新增/更新的 skill 已与各执行岗 `workspace*/skills/` 对齐（例如已执行 `org/scripts/sync-skills-to-agent-workspaces.sh`），**或**
- [ ] 已注明 **仅主 workspace** 使用并写明原因（何岗、为何不必同步）

## 验收命令（必填）

未在本节所列命令（或等价检查）**跑通并留痕前**，**任何岗位**禁止对主人或飞书群宣称「已完成」「已推送」「已准奏」等。

```bash
# 至少一条可复制命令，例如：pnpm test / pytest / bash verify_xxx.sh
```

## 验收（司驳 / 镜语按职填写）

- **司驳**（工程向）：引用上节命令输出或等价证据 → **准奏** / **封驳**（封驳须写返工步骤）。
- **镜语**（内容向）：按 `RUNBOOK` 影视/内容专节 checklist。
