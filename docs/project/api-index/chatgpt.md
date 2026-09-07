# ChatGPT 内部接口索引

> 最后更新：2026-09-07
> 说明：以下是网页当前使用的非公开接口，只作为集中维护点。

| 方法与路径 | 用途 | 空间头 | 主要错误 |
| --- | --- | --- | --- |
| `GET /api/auth/session?unstable_client=true` | 取得当前会话访问令牌 | 无 | 401、无令牌 |
| `GET /backend-api/accounts` | 从新版 `items[].id/name` 补充团队空间名称 | 无 | 401、404 |
| `GET /backend-api/accounts/check/v4-2023-04-27` | 兼容旧版账号目录结构 | 无 | 401、404 |
| `GET /backend-api/accounts/check` | 补充团队空间名称兜底 | 无 | 401、404 |
| `GET /backend-api/conversations` | 普通/归档会话摘要分页 | Team 时需要 | 401、403、429 |
| `GET /backend-api/conversation/{id}` | 完整会话树 | Team 时需要 | 403、404、429 |
| `GET /backend-api/conversations/{id}` | 新版分页聊天详情回退 | Team 时需要 | 403、404、429 |
| `GET /backend-api/gizmos/snorlax/sidebar` | 项目列表 | Team 时需要 | 403、404、429 |
| `GET /backend-api/gizmos/{id}/conversations` | 项目会话分页 | Team 时需要 | 403、404、429 |
| `GET /backend-api/files/download/{fileId}` | 用户附件/图片下载元数据或二进制 | Team 时需要 | 403、404、410 |
| `GET /backend-api/conversation/{id}/interpreter/download` | GPT 生成文件 | Team 时需要 | 403、404、410 |
| `PATCH /backend-api/conversation/{id}` | 恢复新聊天标题；失败后尝试网页侧栏重命名 | Team 时需要 | 400、403、404、429 |

## 请求头

- `Authorization: Bearer <session access token>`
- `oai-device-id: <current device id>`（能取得时）
- `ChatGPT-Account-Id: <workspace id>`（团队空间）

## RPC 契约

| 动作 | 输入 | 输出 |
| --- | --- | --- |
| `GET_CONTEXT` | 无 | 个人空间、检测到的 Workspace 名称/ID/套餐、当前页面 |
| `LIST_CONVERSATIONS` | `workspaceId/includeArchived/includeProjects` | 会话摘要数组 |
| `START_EXPORT` | 选中摘要、格式、附件类别 | 页面内触发 ZIP 下载，返回 `jobId`、文件名和结果统计 |
| `STOP_JOB` | `jobId` | 是否已标记停止 |
| `IMPORT_ONE` | 标题、紧凑历史提示词、目标空间 | 新 Conversation ID、`contextRestored`、`reformatted`、`titleRestored`、`titleMethod` 与可选警告详情 |

所有 RPC 均带 `channel`、`version`、`requestId`，错误返回稳定的 `code/message/details`。

`IMPORT_ONE` 会先发送历史上下文并等待“已恢复”完整结束，再发送“重新整理一下内容排版并进行输出”。只有第二次回答停止生成且文本稳定后，单条任务才返回。标题 PATCH 是非公开接口；失败时页面 Runtime 会尝试当前侧栏的内联重命名，仍失败才要求手动改名。
