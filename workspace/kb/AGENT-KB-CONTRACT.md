# Agent 知识库沉淀契约（全工具通用）

> **适用**：Cursor、Codex、Claude Code、Workbuddy、Hermes、以及本机任何会改代码 / 推进项目的 Agent。  
> **真源（唯一）**：`/Users/graves/Data/Chiron`（GitHub: `DogeCoding/Chiron`）  
> **契约正本**：`/Users/graves/Data/Chiron/AGENT-CONTRACT.md`  
> **Runtime Web**：`http://127.0.0.1:9120/c/k6d4vfv8/`（Tailscale 可用局域网 IP）

## 1. 知识库是什么

可复用的**知识点单元**（非项目 README）：面试题、踩坑、架构决策、长文/episode 等。

## 2. 默认写哪里

| 路径 | 用途 |
|------|------|
| **`Chiron/content/<graph-id>/.../*.md`** | 按知识图谱组织的 Markdown 正文 |
| **`Chiron/units/<id>/`** | 稳定 ID：`meta.yaml` + `history.jsonl`；`body.path` 指向 content 或本地 `unit.md` |
| `Chiron/private/<id>/` | `sensitivity: private`（**git-crypt**） |
| `Chiron/taxonomy/graphs/*.yaml` | 图谱 |
| **`/Users/graves/Data/MyBlogData`** | **只读归档** — **禁止写入 / 禁止回流同步** |

索引：launchd `ai.chiron.index-watch` 自动重建；也可 `~/Data/Chiron/scripts/rebuild-indexes.sh`。

创建：`~/Data/Chiron/scripts/new-unit.py --title "…" --stacks ios --kinds interview`  
更新史：`scripts/record-update.py <id> --summary "…"`

## 3. 元数据

见 `Chiron/schemas/unit-meta.schema.json`。`links.source.system: myblog` 仅历史溯源。

## 4. 何时必须写

用户纠正、可复用解法、面试/架构结论。**禁止**只说「已记住」。写进 Chiron，不要写回 MyBlogData。

## 5. 隐私

`sensitivity: private` → `private/`；密钥 `~/Data/.secrets/chiron.git-crypt.key`。
