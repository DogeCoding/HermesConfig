# 火山方舟 Coding Plan — 各岗默认模型（2026-09 续费套餐）

端点（各 profile：`custom_providers.volc-coding`）：

- OpenAI 兼容：`https://ark.cn-beijing.volces.com/api/coding/v3`
- 密钥：`VOLCENGINE_CODING_API_KEY`（在 profile `.env` / 根 `.env`，勿提交 Git）

套餐内可用模型（控制台「语言模型」）：

| 控制台名 | Hermes `model.default`（约定） |
|----------|--------------------------------|
| Doubao-Seed-2.0-lite | `doubao-seed-2.0-lite` |
| Doubao-Seed-Evolving | `doubao-seed-evolving` |
| Doubao-Seed-2.1-turbo | `doubao-seed-2.1-turbo` |
| DeepSeek-V4-Flash | `deepseek-v4-flash` |
| DeepSeek-V4-Pro | `deepseek-v4-pro` |
| Kimi-K2.7-Code | `kimi-k2.7-code` |
| Kimi-K3 | `kimi-k3` |
| GLM-5.3-Flash | `glm-5.3-flash` |
| GLM-5.3 | `glm-5.3` |
| MiniMax-M3 | `minimax-m3` |

## 岗责分配

| Profile | 角色 | 默认模型 | 理由 |
|---------|------|----------|------|
| `feishu-main` | 枢衡（编排 / Harness） | `minimax-m3` | 旗舰通用，适合多步工具与派单 |
| `feishu-juyi` | 剧绎（长文创作） | `doubao-seed-2.1-turbo` | Seed 2.1 高质量长文与结构化 |
| `feishu-jingyu` | 镜语（审核） | `glm-5.3` | 复杂逻辑与深推理 |
| `oc-jiangzuo` | 匠作（工程） | `kimi-k2.7-code` | 代码专用 |
| `oc-danqing` | 丹青（视觉管线） | `doubao-seed-evolving` | 多场景演进能力 |
| `oc-sibo` | 司驳（裁决） | `deepseek-v4-pro` | 强推理与证据链 |
| `oc-jifu` | 计府（拆解分析） | `kimi-k3` | 复杂问题求解 |
| `oc-shengmo` | 绳墨（检索吏务） | `doubao-seed-2.0-lite` | 快、省，适合检索与填单 |

备用（可按任务临时切换）：`deepseek-v4-flash` / `glm-5.3-flash` 作轻量岗；若某 ID 被方舟拒绝，以控制台实际 model id 为准改 `config.yaml`。
