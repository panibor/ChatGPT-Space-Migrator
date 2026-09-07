# v0.3.1：聊天时间格式兼容修复

## 状态

已完成，可发布。

## 根因

ChatGPT 新版聊天摘要可能使用 `created_at`、`updated_at`，并返回 ISO 时间字符串。旧代码把时间值直接乘以 1000，再调用 `toISOString()`；字符串运算得到 `NaN`，最终抛出 `Invalid time value`，使整批导出停止。

## 修复范围

- 统一解析秒时间戳、毫秒时间戳、数字字符串和 ISO 时间字符串。
- 兼容新旧时间字段名及驼峰字段名。
- 列表显示、日期筛选和导出目录统一使用标准化后的秒时间戳。
- 无效或超出日期范围的值回退到当前导出日期，不再抛出异常。

## 验收

- ISO 时间摘要可正常加载，更新时间显示为本地时间。
- 选中聊天可生成真实 ZIP，不再出现 `Invalid time value`。
- ZIP 同时包含 JSON、Markdown 和 Word。
- JSON 与 Word 均包含测试用户问题和 ChatGPT 回答。
- DOCX 包含标准 `word/document.xml`。
- 浏览器控制台 0 error、0 warning。
- 自动测试、静态检查、语法检查和依赖审计通过。

完整审查与验证证据见 [review.md](review.md)。
