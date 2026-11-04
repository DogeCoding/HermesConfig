# Graves 本地知识库

可复用知识点单元（非项目 README 目录）。契约见 `AGENT-KB-CONTRACT.md`。

## 目录

| 路径 | 用途 |
|------|------|
| **`units/<project>/<category>/*.md`** | **唯一真源**：知识点（面试题、踩坑、架构结论等） |
| `catalog.json` | 项目登记（id / 路径 / 标签）；Web 用标题映射 |
| `inbox/` | 临时草稿，24h 内归入 units |
| `handbooks/` | 岗责手册（流程级，不是知识点） |
| `templates/unit.md` | 知识点模板 |
| `web/server.py` | 扫描 units 的只读 Web（:9120） |

## 约定

1. 面试题只手工写 md；题库 JSON 另线优化，不自动灌库。  
2. 有学习信号必须写 `units/`，禁止只说「已记住」。  
3. Web：`http://127.0.0.1:9120/c/k6d4vfv8/`（跨设备 Tailscale）。
