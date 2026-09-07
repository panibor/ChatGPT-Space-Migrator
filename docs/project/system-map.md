# 系统地图

> 最后更新：2026-09-07
> 范围：Chrome / Edge 本地扩展

## 模块

| 模块 | 责任 | 依赖 |
| --- | --- | --- |
| Popup | 打开独立工具页 | Chrome Tabs API |
| 工具页 | 用户设置、筛选、文件预检和任务进度 | 内容脚本 RPC |
| 内容脚本 | 扩展与页面主世界的受控消息桥 | Runtime、DOM `postMessage` |
| 页面 Runtime | 登录态、内部接口、数据净化、导出、同源下载与单条导入 | ChatGPT 当前会话、JSZip、docx |
| Vendor | 本地压缩和 DOCX 生成 | JSZip 3.10.1、docx 9.7.1 |

## 依赖方向

```text
Popup -> 工具页 -> 内容脚本 -> 页面 Runtime -> ChatGPT 内部接口
                                     -> Vendor -> 页面同源下载
```

## 边界

- 访问令牌只存在页面 Runtime 内存中。
- 工具页不接收令牌、不调用第三方服务。
- 页面 Runtime 在 ChatGPT 页面内生成并下载 ZIP，不把 Blob URL 或二进制文件跨上下文传递。
- 页面 Runtime 只接受固定版本、固定频道和白名单动作。
- 附件跨域 URL 必须通过 HTTPS 主机白名单。

## 待确认

- ChatGPT 内部接口和 DOM 没有公开稳定性承诺，需要真实登录环境验证。
