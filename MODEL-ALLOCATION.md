# 火山方舟 Coding Plan — 各岗默认模型

端点（各 profile 已配置 `custom_providers.volc-coding`）：

- OpenAI 兼容：`https://ark.cn-beijing.volces.com/api/coding/v3`
- 密钥环境变量：`VOLCENGINE_CODING_API_KEY`（勿提交到 Git，见 `.gitignore`）

以下为 **2026-05** 控制台所列模型与职责对齐；若方舟侧模型 ID 有变更，只需改对应 `profiles/<name>/config.yaml` 的 `model.default`。

| Profile | 组织角色 | 默认模型 | 选型理由（与控制台说明一致） |
|---------|----------|----------|-------------------------------|
| `feishu-main` | 枢衡（编排、多通道、Harness） | `minimax-m2.7` | 面向复杂 Agent / 工具链与多步任务 |
| `feishu-juyi` | 剧绎（小说创作、长文本） | `doubao-seed-2.0-pro` | 旗舰通用、长上下文、结构化生成与工具调用 |
| `feishu-jingyu` | 镜语（审核、签字） | `glm-5.1` | 复杂逻辑与深推理、智谱旗舰 |
| `oc-jiangzuo` | 匠作（工程实现） | `doubao-seed-2.0-code` | Seed 2.0 代码与 Agentic 编程场景 |
| `oc-danqing` | 丹青（视觉相关交付） | `doubao-seed-2.0-code` | 代码 + VLM 能力，偏实现与多模态管线 |
| `oc-sibo` | 司驳（验收 / 裁决） | `kimi-k2.6` | 复杂问题与深推理，适合独立证据链判断 |
| `oc-jifu` | 计府（拆解、边界、分析） | `glm-5.1` | 复杂逻辑、低消耗旗舰 |
| `oc-shengmo` | 绳墨吏务（Skill 检索、任务单字段） | `doubao-seed-2.0-lite` | 质量与速度平衡，适合检索与非超长推理 |

未使用：`auto`（可由你在枢衡侧自行试验调度）、`doubao-seed-code`（与 `2.0-code` 重叠时优先保留匠作/丹青用 `2.0-code`）。
