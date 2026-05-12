# 技能包元数据头（agentskills.io / Hermes 技能生态对齐）

复制到各 `SKILL.md` 顶部（YAML 与正文之间空一行），按需删改。

```yaml
---
name: your-skill-id
description: 一句话说明触发场景与产出物（中文）
compatibility: openclaw
metadata:
  openclaw:
    agentHints: [main, juyi]
    paths:
      reads: [~/.openclaw/org/RUNBOOK.md]
      writes: [/Users/graves/Workspace/agent-outputs/]
  version: 1
---
```

正文仍按你们现有 `SKILL.md` 结构编写；**版本与兼容**便于以后若对接外部 Skills Hub 或 Hermes 迁移工具。
