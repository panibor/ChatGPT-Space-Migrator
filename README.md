# ChatGPT 空间迁移助手

一个面向普通用户的 Chrome / Edge Manifest V3 扩展，用于在浏览器本地备份 ChatGPT 个人空间和 Team / Business 空间聊天，并从精简 JSON 恢复可继续对话的历史上下文。

无需打开 F12，无需手动复制 Access Token，也不会把聊天内容发送到第三方服务器。

[![版本](https://img.shields.io/badge/版本-v0.3.5-C17A00)](https://github.com/Huangjiaming95/ChatGPT-Space-Migrator/releases/tag/v0.3.5)
[![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?logo=googlechrome&logoColor=white)](#浏览器要求)
[![Edge](https://img.shields.io/badge/Edge-支持-0078D7?logo=microsoftedge&logoColor=white)](#浏览器要求)
[![运行方式](https://img.shields.io/badge/运行方式-浏览器本地-2E7D32)](#权限与隐私)
[![License](https://img.shields.io/badge/License-未授权再分发-lightgrey)](#许可证)

> [!IMPORTANT]
> 本项目通过 ChatGPT 网页内部接口工作，并非 OpenAI 官方迁移工具。导入是“把旧问答作为上下文恢复到独立新聊天”，不是向 ChatGPT 数据库写回原始消息。

![ChatGPT 空间迁移助手导出界面](docs/images/export-success.png)

## 快速导航

- [功能](#功能)
- [安装](#安装)
- [导出聊天](#导出聊天)
- [导入聊天](#导入聊天)
- [权限与隐私](#权限与隐私)
- [常见问题](#常见问题)
- [本地开发与验证](#本地开发与验证)

## 它能做什么

| 需求 | 支持情况 | 说明 |
| --- | --- | --- |
| 个人空间备份 | 支持 | 普通、归档和项目聊天统一加载 |
| Team / Business 空间备份 | 支持 | 使用真实空间名称，不要求手填 Workspace ID |
| 选择特定聊天导出 | 支持 | 可按标题、项目、状态和日期筛选 |
| JSON / Markdown / Word | 支持 | 三种格式可任意组合 |
| 附件、图片和 GPT 文件 | 可选 | 逐项下载，失败会生成诊断报告 |
| 批量恢复为独立新聊天 | 支持 | 每份有效 JSON 创建一条新聊天并严格串行处理 |
| 恢复原标题 | 尽力恢复 | 接口失败后尝试侧栏重命名，仍失败则在报告中提示 |
| 原样恢复旧消息气泡和分支 | 不支持 | ChatGPT 没有公开的历史消息写入接口 |

## 功能

- 支持 ChatGPT 个人空间和多个 Team / Business 空间。
- 团队空间使用真实名称显示，Workspace ID 只在内部请求中使用。
- 统一加载普通聊天、归档聊天和项目聊天。
- 支持按标题、项目名、Conversation ID、范围、归档状态和日期筛选。
- 支持只选择部分聊天导出，也可以全选筛选结果。
- 支持 JSON、Markdown、Word 三种格式，可任意组合。
- 可选下载用户上传附件、可见图片和 GPT 生成文件。
- 生成 JSON 与 Markdown 两份附件诊断报告。
- 自动清理搜索参数、思考元数据、隐藏消息和引用私有标记。
- 只保留用户输入与 ChatGPT 最终可见回答。
- 大量聊天采用分页加载、每次渲染 100 条、低并发详情抓取和 429 退避。
- 支持选择精简 JSON 文件夹导入，每份 JSON 创建一条独立新聊天。
- 导入必须先试导一条；试导成功后才开放批量导入。
- 历史上下文恢复后自动发送“重新整理一下内容排版并进行输出”，等完整回答结束后再处理下一份。
- 支持停止任务、失败隔离和导入结果报告；整理或标题恢复失败会降级为警告，不会重复创建聊天。

## 重要说明

### 导出是本地备份

扩展读取当前浏览器已经登录的 ChatGPT 页面，通过 ChatGPT 网页正在使用的接口获取聊天内容。生成 JSON、Markdown、Word 和 ZIP 的过程都在浏览器本地完成。

### 导入是上下文恢复

ChatGPT 没有公开接口允许第三方工具任意插入旧 Assistant 消息。因此本扩展不能把旧记录恢复成原来的逐条消息气泡。

导入时会把一份旧问答整理成紧凑历史上下文，发送到一条新聊天中。ChatGPT 回复“已恢复”并结束生成后，扩展会自动再发送“重新整理一下内容排版并进行输出”，等待整理后的完整回答，然后尝试把新聊天标题改回原标题。整理或标题处理失败不会否定已经完成的上下文恢复，报告会把该条记录为“成功但有警告”。恢复后的聊天可以继续提问，但以下信息无法原样还原：

- 原消息气泡和消息 ID；
- 原始分支结构；
- 精确消息时间线；
- 当时使用的模型状态、工具状态和临时运行环境。

本项目不是 OpenAI 官方迁移工具。

## 浏览器要求

- Google Chrome 或 Microsoft Edge；
- 支持 Manifest V3 的较新版本；
- 已登录 `https://chatgpt.com/`；
- 允许扩展访问 ChatGPT 页面。

Firefox、Safari 和移动端浏览器当前不在支持范围内。

| 环境 | 状态 |
| --- | --- |
| Google Chrome 桌面版 | 支持 |
| Microsoft Edge 桌面版 | 支持 |
| ChatGPT 个人空间 | 支持 |
| ChatGPT Team / Business 空间 | 支持，需当前账号有访问权限 |
| Firefox / Safari | 未适配 |
| 手机和平板浏览器 | 未适配 |

## 安装

### 使用 Release ZIP

1. 从 [GitHub Releases](https://github.com/Huangjiaming95/ChatGPT-Space-Migrator/releases/latest) 下载 `ChatGPT-Space-Migrator-v0.3.5.zip`。
2. 把 ZIP 解压到一个固定目录，不要直接选择 ZIP 文件。
3. Chrome 打开 `chrome://extensions/`；Edge 打开 `edge://extensions/`。
4. 开启“开发者模式”。
5. 点击“加载已解压的扩展程序”。
6. 选择解压后包含 `manifest.json` 的目录。
7. 打开并登录 ChatGPT，然后刷新 ChatGPT 页面一次。
8. 点击扩展图标，选择“打开迁移工具”。

安装包的 SHA-256 请以对应 GitHub Release 页面显示的校验值为准；每次重新打包后校验值都会变化。

### 从源码安装

克隆或下载本仓库后，直接在扩展管理页加载仓库根目录。运行扩展不需要执行 `npm install`，`node_modules` 只用于开发测试。

升级旧版本时，请删除旧版或在扩展管理页重新加载新版目录，然后刷新所有已打开的 ChatGPT 页面。旧页面不会自动替换已经运行的扩展代码。

## 导出聊天

1. 保持一个已经登录的 ChatGPT 标签页处于打开状态。
2. 打开迁移工具，点击右上角“连接 ChatGPT”。
3. 在“来源空间”中选择个人空间或团队空间名称。
4. 点击“加载聊天”。此时只读取轻量摘要，不下载完整正文和附件。
5. 使用搜索、范围、归档状态和日期条件缩小列表。
6. 勾选需要导出的聊天，或点击“全选筛选结果”。
7. 至少选择一种导出格式。
8. 按需勾选附件类别；附件默认全部关闭。
9. 点击“导出选中项”。
10. 等待界面显示“已触发下载”，然后在浏览器下载记录中确认 ZIP 已保存。

v0.3.0 起，ZIP 在 ChatGPT 页面内生成并从同一页面触发下载，与本地 F12 脚本和参考导出器采用相同方式，避免跨页面 Blob URL 被浏览器阻止。工具页显示“已触发下载”后，请在 Chrome / Edge 下载记录中确认文件落盘。

## 筛选规则

| 条件 | 说明 |
| --- | --- |
| 搜索 | 匹配聊天标题、项目名称或 Conversation ID |
| 范围 | 全部、项目外、项目内 |
| 状态 | 全部、未归档、已归档 |
| 时间字段 | 按创建时间或更新时间判断 |
| 日期 | 支持开始日期和结束日期，可单独填写 |

界面每次只渲染 100 条结果。“全选筛选结果”会选择全部符合条件的聊天，不局限于当前已经显示的 100 条。

## 导出格式

| 格式 | 用途 | 内容 |
| --- | --- | --- |
| JSON | 后续导入、结构化备份 | 标题、来源 ID、时间、空间、项目、精简消息和附件索引 |
| Markdown | 阅读、知识库、版本管理 | 标题、角色、时间、正文和附件链接 |
| Word | 阅读、归档、打印 | 标题、用户问题、ChatGPT 回答、时间和附件清单 |

三种格式来自同一个标准化消息模型，因此引用清理、垃圾消息过滤和角色顺序保持一致。

### 精简 JSON 示例

```json
{
  "format": "chatgpt-team-conversation-v1",
  "version": 1,
  "source": "chatgpt-space-migrator",
  "sourceConversationId": "conversation-id",
  "title": "示例聊天",
  "scope": "workspace",
  "workspaceId": "internal-workspace-id",
  "archived": false,
  "projectId": null,
  "projectTitle": null,
  "messages": [
    {
      "role": "user",
      "content": "用户的问题"
    },
    {
      "role": "assistant",
      "content": "ChatGPT 的最终可见回答"
    }
  ],
  "attachments": []
}
```

导入器只接受 `format` 为 `chatgpt-team-conversation-v1` 的精简 JSON。导出报告、附件报告和其他 JSON 会被忽略并记录原因。

## ZIP 目录结构

```text
chatgpt_team_selected_2026-09-07.zip
├─ 聊天/
│  └─ 2026-09-07_普通聊天标题/
│     ├─ 2026-09-07_普通聊天标题.json
│     ├─ 2026-09-07_普通聊天标题.md
│     ├─ 2026-09-07_普通聊天标题.docx
│     └─ 附件/
│        └─ 资料.pdf
├─ 项目/
│  └─ 项目名称/
│     └─ 2026-09-07_项目聊天标题/
├─ 附件诊断报告.json
├─ 附件诊断报告.md
└─ 导出结果.json
```

只有启用至少一种附件类别时，才会生成附件诊断报告。

## 内容清理规则

扩展沿当前可见分支读取消息，只保留 `user` 和 `assistant` 两种角色，并过滤：

- 系统消息和工具消息；
- `thoughts`、analysis 和 reasoning recap；
- 页面标记为不可见的消息；
- 搜索参数与内部调用文本；
- `source_analysis_msg_id` 等分析元数据；
- “思考了几秒”等状态文本；
- ChatGPT 私有引用标记。

结构化网页引用会尽量转换为普通 Markdown 链接。附件和正文使用同一个当前分支，避免把已经放弃的旁支内容混入导出包。

## 附件

附件类别默认关闭，以减少请求数量和导出时间。

| 类别 | 常见来源 |
| --- | --- |
| 用户上传附件 | 用户消息的附件元数据 |
| 可见图片 | 消息中的图片资源指针、生成图片资源 |
| GPT 生成文件 | ChatGPT 沙盒或代码解释器生成的下载链接 |

附件逐个下载。单个附件失败不会中断聊天正文导出，失败原因会写入诊断报告，包括 Conversation ID、Message ID、文件名、类别、HTTP 状态和错误代码。

跨域附件只允许 HTTPS 的 ChatGPT、OpenAI 和 `oaiusercontent.com` 域名。Access Token 不会发送到跨域附件地址。

## 导入聊天

1. 先在 ChatGPT 中切换到目标个人空间或 Team / Business 空间。
2. 回到迁移工具，重新点击“连接 ChatGPT”。
3. 打开“导入聊天”，确认“目标空间”已自动选中当前 ChatGPT 空间。
4. 选择本扩展导出的 JSON 所在文件夹。可以选择整个解压后的导出目录。
5. 检查有效聊天数、问答消息数、正文字符数和忽略文件数。
6. 点击“试导第一条”。
7. 确认新聊天收到“已恢复”，并自动出现第二条用户消息“重新整理一下内容排版并进行输出”。
8. 等待整理后的完整回答结束。扩展此时才会恢复原标题并把该条标记为完成。
9. 试导成功后，点击“继续批量导入”。
10. 任务结束后下载导入报告。

每份 JSON 会建立一条独立新聊天。试导过的第一份文件会自动从后续批量队列中排除，避免重复创建。

导入会真实创建聊天。每份记录包含历史恢复和内容整理两次模型消息，耗时与模型用量通常约为旧版流程的两倍。建议先用少量、不重要的记录验证目标空间和效果。

## 性能与失败处理

- 列表接口按页读取，只保存摘要。
- 只有选中的聊天才读取完整正文。
- 不导出附件时使用两个详情 worker。
- 启用附件时改为单 worker，确保附件串行下载。
- HTTP 429 和服务端 5xx 使用退避重试。
- 项目游标去重，避免异常接口返回重复游标时无限翻页。
- 单条聊天或附件失败会进入报告，其余条目继续处理。
- 点击停止后，不再开始新的聊天任务；已经完成的结果仍会打包。

ZIP 和 Word 组件只在开始导出时注入 ChatGPT 页面，平时不会随网页启动加载。

## 权限与隐私

### 扩展权限

| 权限 | 用途 |
| --- | --- |
| `tabs` | 查找用户已经打开的 ChatGPT 标签页；导入每份记录前打开新聊天页 |
| `scripting` | 开始导出时按需加载扩展自带的 ZIP 和 Word 组件 |

主机权限仅包含：

```text
https://chatgpt.com/*
https://*.chatgpt.com/*
https://chat.openai.com/*
```

### 数据边界

- 不提供遥测；
- 不接入第三方分析服务；
- 不把聊天内容发送到项目作者服务器；
- 不使用运行时 CDN；
- Access Token 只保存在 ChatGPT 页面内存，不写入扩展存储或本地文件；
- Token 不通过扩展消息返回到工具页；
- 输出文件只保存到浏览器下载目录。

## 常见问题

### 下拉框只显示“未命名空间”

先刷新 ChatGPT 页面，再重新连接。扩展会依次从登录会话、页面账号状态和 ChatGPT 账号接口读取名称。如果 ChatGPT 没有返回名称，扩展不会用 Workspace ID 冒充名称，而是显示“未命名空间 N”。

### 点击“连接 ChatGPT”没有成功

确认：

1. 已经打开并登录 `chatgpt.com`；
2. 安装或更新扩展后刷新过 ChatGPT 页面；
3. 当前不是登录验证、验证码或网络错误页面；
4. 没有使用无痕窗口，或者已允许扩展在无痕窗口运行。

### 点击导出后找不到 ZIP

v0.3.0 已改为由 ChatGPT 页面同源触发下载。请打开 `chrome://downloads/` 或 `edge://downloads/` 检查：

- 下载是否被浏览器策略阻止；
- 默认下载目录是否仍然存在；
- 磁盘空间是否充足；
- ChatGPT 网站的自动下载是否被浏览器策略阻止；
- 安全软件是否隔离了 ZIP。

如果工具页显示“已触发下载”但下载记录中没有文件，请刷新 ChatGPT 页面、重新连接后再试，并把错误文本、浏览器版本和导出选项附到 Issue。

### 聊天列表不完整

项目聊天、归档聊天和普通聊天来自不同接口，加载时间可能不同。等待“列表加载完成”后再筛选。大量聊天遇到 429 时会自动退避；仍失败时等待几分钟后重试。

### Word 没有生成

确认已经勾选 Word。Word 组件在导出开始时才加载；如果浏览器或安全策略阻止脚本注入，工具页会显示“Word 生成组件未加载”或相关权限错误。

### 附件缺失

旧附件的临时地址可能过期，部分生成文件也可能已被服务器清理。正文仍会导出，具体失败原因请查看 `附件诊断报告.json` 或 `附件诊断报告.md`。

### 导入后为什么只有一条上下文消息

这是设计边界，不是丢失数据。扩展把完整旧问答作为历史上下文发送，无法调用公开接口写入旧 Assistant 气泡。所有旧问答仍保存在发送的上下文和本地 JSON 中。

### 团队空间导入提示空间不匹配

先在 ChatGPT 页面手动切换到目标团队空间，再回工具页点击“连接 ChatGPT”。为了避免把公司记录写进错误空间，扩展不会自动绕过这项检查。

### 内容已恢复，但提示标题需要手动重命名

扩展会先调用 ChatGPT 当前网页的标题接口；接口拒绝后，再尝试通过侧栏的内联编辑恢复原标题。两种方式都失败时，聊天内容和整理结果仍然保留，也不会重复导入。请按报告中的原标题在 ChatGPT 侧栏手动重命名。HTTP 状态等技术详情只写入导入报告，不在进度日志中打扰正常使用。

## 技术架构

```text
Popup
  └─ 打开独立工具页
       ├─ 会话摘要、筛选、任务状态
       ├─ 会话选择与任务状态
       └─ Chrome Port RPC
            ↓
隔离世界 Content Script
            ↓ window.postMessage
ChatGPT 页面主世界 Runtime
       ├─ 当前登录态与空间目录
       ├─ ChatGPT 网页接口
       ├─ 消息净化与附件下载
       ├─ JSON / Markdown / Word
       └─ JSZip 生成 ZIP 并同源触发下载
```

Token、ZIP 和二进制附件不会通过扩展消息链传回工具页。页面 Runtime 在 ChatGPT 页面内生成 ZIP，并使用同源 Blob URL 触发一次下载，随后延时释放 URL。

## 使用的网页接口

以下接口由 ChatGPT 网页使用，并非稳定的公开 API：

```text
GET /api/auth/session?unstable_client=true
GET /backend-api/accounts
GET /backend-api/accounts/check/v4-2023-04-27
GET /backend-api/accounts/check
GET /backend-api/conversations
GET /backend-api/conversation/{conversationId}
GET /backend-api/gizmos/snorlax/sidebar
GET /backend-api/gizmos/{projectId}/conversations
GET /backend-api/files/download/{fileId}
GET /backend-api/conversation/{conversationId}/interpreter/download
PATCH /backend-api/conversation/{conversationId}
```

ChatGPT 更新网页、接口或 DOM 后，扩展可能需要同步升级。请不要把它用于唯一备份；重要数据应保留多个副本。

## 项目结构

```text
├─ manifest.json
├─ popup/                 # 扩展弹窗
├─ tool/                  # 导出与导入工具页
├─ content/               # 隔离世界消息桥
├─ page/                  # ChatGPT 页面 Runtime
├─ shared/                # 消息净化和共享模型
├─ vendor/                # JSZip、docx 及许可证
├─ tests/                 # Node 自动测试与夹具
├─ scripts/               # 项目静态检查
├─ docs/                  # 设计、版本和接口文档
└─ release/               # 本地构建的发布包
```

## 本地开发与验证

建议使用 Node.js 20 或更高版本。

```powershell
npm install
npm test
npm run check
```

项目验证覆盖：

- 当前会话分支提取；
- 隐藏消息和垃圾内容过滤；
- 引用清理；
- 精简 JSON 预检与恢复提示词；
- 聊天筛选；
- Markdown 生成；
- 附件地址白名单；
- 团队空间名称提取与去重；
- 浏览器版 DOCX 实际打包和解包检查；
- Manifest、权限、主机范围、UTF-8、依赖和 Token 边界。

发布前还应在隔离浏览器完成一条聊天的 JSON 导出，并检查浏览器下载状态和 ZIP 内容。

## 版本记录

### v0.3.4

- 每份聊天收到“已恢复”后，自动发送“重新整理一下内容排版并进行输出”。
- 等待第二次 Assistant 回答新增、停止生成且文本稳定后，才继续下一份 JSON。
- 标题接口 HTTP 400 后改用 ChatGPT 侧栏内联重命名兜底；仍失败时给出手动改名提示。
- 导入报告增加上下文恢复、重新整理、标题恢复、标题方式和技术警告详情。

### v0.3.5

- 导出按钮在加载、导出、打包、成功、失败和停止阶段显示对应文案与状态动画。
- 导入按钮在预检、试导、批量导入和停止阶段即时反馈，完成后显示剩余数量或报告数量。
- 任务区增加等待、处理中、完成、提醒、失败和停止状态，进度条同步更新可读说明。
- 主操作增加重复点击保护、稳定按钮宽度、成功/失败图标和 `aria-busy` / `aria-live` 无障碍状态。
- 增加 UI 交互状态合约测试，保留减少动效模式支持。

### v0.3.3

- 修复聊天正文已经恢复成功、仅标题接口返回 HTTP 400 时仍显示“试导未通过”的误报。
- 标题恢复改为可降级后处理：正文导入成功后记录警告、保留 Conversation ID，并排除重复导入。
- 兼容新版账号目录的 `items[].id/name`，团队空间下拉框显示真实名称。
- 增加标题请求短延迟与有限重试，并保留标题恢复成功的原有路径。

### v0.3.2

- 修复连接团队空间后，导入目标错误默认显示为“个人空间”的问题。
- 导入任务开始时固定目标空间，ChatGPT 页面刷新和扩展重连不会再把目标重置为个人空间。
- 重连完成后恢复正确的空间选择与连接状态，避免试导阶段误报空间不一致。

### v0.3.1

- 修复新版聊天列表返回 ISO 时间字符串时，导出报错 `Invalid time value` 的问题。
- 同时兼容秒时间戳、毫秒时间戳、数字字符串、ISO 时间字符串和新版时间字段名。
- 无效或超出范围的时间会安全回退，不再中断整批导出。

### v0.3.0

- 修复旧聊天详情接口失效后整批导出为空的问题，增加新版分页详情接口回退。
- 兼容新版详情接口的 `messages` 数组和多种消息结构。
- ZIP 改为在 ChatGPT 页面内同源触发下载，解决跨扩展页面 Blob URL 无法保存的问题。
- Access Token 增加页面状态与两个 Session 接口回退。
- 项目或归档接口失败时保留已经加载的普通聊天，并显示部分失败提示。
- 移除不再需要的 `downloads` 权限。

### v0.2.0

- 团队空间下拉框改为显示真实名称，不再显示截断 Workspace ID。
- 导出 ZIP 改由浏览器下载管理器保存并等待完成。
- 下载失败或中断时显示明确错误，不再误报成功。
- 增加账号对象误识别测试和完整浏览器下载验证。
- 重写 GitHub 项目说明。

### v0.1.0

- 完成个人与团队空间聊天列表、筛选和选择导出。
- 支持 JSON、Markdown、Word、附件诊断和上下文恢复导入。

## 参考项目与第三方许可

- [huhusmang/ChatGPT-Exporter](https://github.com/huhusmang/ChatGPT-Exporter)：参考 Manifest V3、空间列表、会话选择、附件发现和诊断思路。本项目核对时未在其仓库根目录发现标准许可证，因此没有复制其源码。
- [buraste/chatgpt-migration](https://github.com/buraste/chatgpt-migration)：MIT；参考每条聊天独立 JSON、时间排序和文件名净化思路。
- [JSZip 3.10.1](https://stuk.github.io/jszip/)：MIT 或 GPL-3.0-or-later，本项目按 MIT 条款使用。
- [docx 9.7.1](https://docx.js.org/)：MIT。

第三方许可证副本位于 `vendor/`。

## 许可证

本项目目前没有附加开源许可证。仓库公开仅表示源码可查看，不代表自动授权复制、修改、分发或商用。第三方组件继续遵循各自许可证，许可证副本见 `vendor/`。

## 反馈问题

提交 Issue 时建议包含：

- Chrome / Edge 版本；
- 扩展版本；
- 个人空间或 Team / Business 空间；
- 是否包含归档、项目或附件；
- 选择的导出格式；
- 工具页显示的错误文本；
- `导出结果.json` 或诊断报告中的错误代码。

请先删除报告中的公司名称、Conversation ID、Workspace ID、文件名和其他敏感信息，再上传到公开 Issue。
