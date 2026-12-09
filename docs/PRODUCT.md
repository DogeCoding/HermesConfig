# Hermes 本机配置与运行时总览

> 路径：`~/.hermes`（配置仓 HermesConfig）  
> 与 `hermes-agent` 运行时、飞书网关、KB Web 协作

## 1. 是什么

**本机 Agent / 网关 / 工作区配置真源**：模型分配、飞书 profile、Skills 约定、组织工作区模板；**不是**业务产品 UI。

## 2. 子功能 / 区域

| 区域 | 说明 |
|------|------|
| `AGENTS.md` | Agent 开工笔记（Skills、Chiron） |
| `MODEL-ALLOCATION.md` | Volc 等模型套餐分配 |
| `config.yaml` / secrets 指针 | 网关与服务配置（密钥在 `~/Data/.secrets`） |
| `workspace/kb` | KB Runtime 契约镜像与 Web |
| `workspace/org` | 组织/Harness 模板与 runs |
| LaunchAgents（系统） | `ai.hermes.kb`、网关等（plist 在 `~/Library/LaunchAgents`） |
| `hermes-agent/` | Agent 运行时安装树（可能独立更新） |

## 3. 主工作流

```
改配置 → 重载对应 LaunchAgent / hermes CLI
可复用结论 → Chiron（非只改 SOUL/记忆）
Skills → npx skills（见 AGENTS.md）
```

## 4. 非目标

- 不替代 Chiron 知识真源  
- 不替代 Radar / Finance 产品仓  

## 5. 架构要点

- 配置同步：GitHub `DogeCoding/HermesConfig`  
- KB Web：`KB_ROOT` → `~/Data/Chiron`；短码路径  
- Node：优先 `~/.hermes/node`（Skills / MCP）  

## 6. 知识库

Chiron：`projects: hermes-org`；图谱可挂 `agent` / `knowledge-ops`。专题 unit 见 Skills、Harness 等既有卡。
